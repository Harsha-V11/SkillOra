const mongoose = require("mongoose");
const User = require("../models/User");
const Block = require("../models/Block");
const Conversation = require("../models/Conversation");
const ChatMessage = require("../models/ChatMessage");
const MessageRequest = require("../models/MessageRequest");
const Notification = require("../models/Notification");
const MessageReport = require("../models/MessageReport");

const COOLDOWN_DAYS = 7;
const isValidId = (value) => mongoose.Types.ObjectId.isValid(value);
const directKeyFor = (a, b) => [String(a), String(b)].sort().join("_");
const isBlocked = async (a, b, session) => {
  let query = Block.findOne({ $or: [{ blocker: a, blockedUser: b }, { blocker: b, blockedUser: a }] });
  if (session) query = query.session(session);
  return Boolean(await query);
};
const getParticipant = (conversation, userId) => conversation.participants.find((p) => String(p.user) === String(userId) && !p.leftAt);
const canAccessConversation = (conversation, userId) => Boolean(conversation && getParticipant(conversation, userId));
const notify = async ({ recipient, sender, type, title, body, conversation, message, metadata = {} }, session) => {
  const user = await User.findById(recipient).select("notifications").session(session);
  if (user && user.notifications !== false) {
    await Notification.create([{ recipient, sender, type, title, body, conversation, message, metadata }], { session });
  }
};

const sendMessageRequest = async (req, res) => {
  let session;
  try {
    const senderId = req.user._id;
    const { recipientId, initialMessage } = req.body || {};
    if (!isValidId(recipientId)) return res.status(400).json({ message: "A valid recipient ID is required." });
    if (String(senderId) === String(recipientId)) return res.status(400).json({ message: "You cannot message yourself." });
    if (typeof initialMessage !== "string" || !initialMessage.trim() || initialMessage.trim().length > 4000) return res.status(400).json({ message: "Message must contain between 1 and 4000 characters." });
    const recipient = await User.findById(recipientId).select("_id name");
    if (!recipient) return res.status(404).json({ message: "Recipient not found." });
    if (await isBlocked(senderId, recipient._id)) return res.status(403).json({ message: "You cannot message this user." });
    const directKey = directKeyFor(senderId, recipient._id);
    const existingConversation = await Conversation.findOne({ type: "direct", directKey });
    if (existingConversation) return res.status(409).json({ message: "A conversation already exists. Continue messaging there.", conversationId: existingConversation._id });
    const pending = await MessageRequest.findOne({ pairKey: directKey, status: "pending" });
    if (pending) return res.status(409).json({ message: String(pending.sender) === String(senderId) ? "Your request is already pending." : "This user has already sent you a request. Respond to it." });
    const rejected = await MessageRequest.findOne({ sender: senderId, recipient: recipient._id, status: "rejected" }).sort({ respondedAt: -1 });
    if (rejected?.nextAllowedRequestAt && rejected.nextAllowedRequestAt > new Date()) return res.status(429).json({ message: "You cannot send another request yet.", nextAllowedRequestAt: rejected.nextAllowedRequestAt });
    session = await mongoose.startSession();
    let created;
    await session.withTransaction(async () => {
      const docs = await MessageRequest.create([{ sender: senderId, recipient: recipient._id, pairKey: directKey, initialMessage: initialMessage.trim(), status: "pending" }], { session });
      created = docs[0];
      await notify({ recipient: recipient._id, sender: senderId, type: "message_request", title: "New message request", body: `${req.user.name || "A SkillOra member"} sent you a message request.`, metadata: { messageRequestId: String(created._id) } }, session);
    });
    req.app.get("io")?.to(`user:${recipient._id}`).emit("notification:new", { type: "message_request", requestId: created._id });
    return res.status(201).json({ message: "Message request sent.", request: created });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "A pending request already exists." });
    console.error("Send message request error:", error);
    return res.status(500).json({ message: "Unable to send message request." });
  } finally { if (session) await session.endSession(); }
};

const getReceivedRequests = async (req, res) => {
  try {
    const requests = await MessageRequest.find({ recipient: req.user._id, status: "pending" }).populate("sender", "name profileImage profession").sort({ createdAt: -1 }).lean();
    res.json({ requests });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to load received requests." }); }
};

const getSentRequests = async (req, res) => {
  try {
    const requests = await MessageRequest.find({ sender: req.user._id }).populate("recipient", "name profileImage profession").sort({ createdAt: -1 }).limit(100).lean();
    res.json({ requests });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to load sent requests." }); }
};

const respondToRequest = async (req, res) => {
  let session;
  try {
    const { requestId } = req.params;
    const { action } = req.body || {};
    if (!isValidId(requestId)) return res.status(400).json({ message: "Invalid request ID." });
    if (!["accept", "reject"].includes(action)) return res.status(400).json({ message: "Action must be accept or reject." });
    session = await mongoose.startSession();
    let response;
    await session.withTransaction(async () => {
      const request = await MessageRequest.findOne({ _id: requestId, recipient: req.user._id, status: "pending" }).session(session);
      if (!request) { const error = new Error("Pending request not found or already processed."); error.status = 404; throw error; }
      if (await isBlocked(request.sender, request.recipient, session)) { const error = new Error("This request cannot be accepted because one user has blocked the other."); error.status = 403; throw error; }
      if (action === "reject") {
        request.status = "rejected";
        request.respondedAt = new Date();
        request.nextAllowedRequestAt = new Date(Date.now() + COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
        await request.save({ session });
        response = { status: "rejected", nextAllowedRequestAt: request.nextAllowedRequestAt };
        return;
      }
      const directKey = directKeyFor(request.sender, request.recipient);
      let conversation = await Conversation.findOne({ type: "direct", directKey }).session(session);
      if (!conversation) {
        const docs = await Conversation.create([{ type: "direct", directKey, createdBy: req.user._id, visibility: "private", participants: [{ user: request.sender, role: "member" }, { user: request.recipient, role: "member" }] }], { session });
        conversation = docs[0];
      }
      const messages = await ChatMessage.create([{ conversation: conversation._id, sender: request.sender, messageType: "text", body: request.initialMessage }], { session });
      conversation.lastMessage = messages[0]._id;
      await conversation.save({ session });
      request.status = "accepted";
      request.conversation = conversation._id;
      request.respondedAt = new Date();
      request.nextAllowedRequestAt = null;
      await request.save({ session });
      await notify({ recipient: request.sender, sender: req.user._id, type: "message_request_accepted", title: "Message request accepted", body: `${req.user.name || "A member"} accepted your message request.`, conversation: conversation._id, message: messages[0]._id }, session);
      response = { status: "accepted", conversationId: conversation._id, createdMessage: messages[0] };
    });
    if (response.status === "accepted") req.app.get("io")?.to(`user:${response.createdMessage.sender}`).emit("notification:new", { type: "message_request_accepted", conversationId: response.conversationId });
    return res.json({ message: `Request ${response.status}.`, ...response });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "A conversation already exists for these users. Refresh your inbox." });
    return res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to respond to message request." });
  } finally { if (session) await session.endSession(); }
};


const startDirectConversation = async (req, res) => {
  try {
    const senderId = req.user._id;
    const recipientId = req.params.userId;

    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({
        message: "Invalid user ID.",
      });
    }

    if (String(senderId) === String(recipientId)) {
      return res.status(400).json({
        message: "You cannot message yourself.",
      });
    }

    const recipient = await User.findById(recipientId).select("_id name");

    if (!recipient) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    if (await isBlocked(senderId, recipientId)) {
      return res.status(403).json({
        message: "Messaging is unavailable for this user.",
      });
    }

    const directKey = directKeyFor(senderId, recipientId);

    let conversation = await Conversation.findOne({
      type: "direct",
      directKey,
    });

    if (!conversation) {
      try {
        conversation = await Conversation.create({
          type: "direct",
          directKey,
          createdBy: senderId,
          visibility: "private",
          participants: [
            { user: senderId, role: "member" },
            { user: recipientId, role: "member" },
          ],
        });
      } catch (error) {
        // Another request may have created it simultaneously.
        if (error.code !== 11000) throw error;

        conversation = await Conversation.findOne({
          type: "direct",
          directKey,
        });
      }
    }

    if (!conversation) {
      return res.status(500).json({
        message: "Unable to open conversation.",
      });
    }

    return res.status(200).json({
      message: "Conversation opened successfully.",
      conversationId: conversation._id,
    });
  } catch (error) {
    console.error("Start direct conversation error:", error);

    return res.status(500).json({
      message: "Unable to start conversation.",
    });
  }
};


const listConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({ type: "direct", participants: { $elemMatch: { user: req.user._id, leftAt: null } }, archivedBy: { $ne: req.user._id } }).populate("participants.user", "name profileImage profession").populate("lastMessage").sort({ updatedAt: -1 }).lean();
    const items = await Promise.all(conversations.map(async (conversation) => {
      const other = conversation.participants.find((p) => String(p.user?._id || p.user) !== String(req.user._id));
      const unreadCount = await ChatMessage.countDocuments({ conversation: conversation._id, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id }, deletedFor: { $ne: req.user._id }, deletedForEveryoneAt: null });
      return { ...conversation, otherUser: other?.user || null, unreadCount };
    }));
    res.json({ conversations: items });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to load conversations." }); }
};

const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    if (!isValidId(conversationId)) return res.status(400).json({ message: "Invalid conversation ID." });
    const conversation = await Conversation.findById(conversationId);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Conversation not found." });
    if (req.query.before && !isValidId(req.query.before)) return res.status(400).json({ message: "Invalid pagination cursor." });
    const before = req.query.before || null;
    const currentParticipant = getParticipant(conversation, req.user._id);
    const query = { conversation: conversationId, deletedFor: { $ne: req.user._id }, deletedForEveryoneAt: null, createdAt: { $gte: currentParticipant.joinedAt } };
    if (before) {
      const cursor = await ChatMessage.findOne({ _id: before, conversation: conversationId }).select("createdAt");
      if (!cursor) return res.status(404).json({ message: "Pagination cursor not found in this conversation." });
      query.createdAt.$lt = cursor.createdAt;
    }
    const messages = await ChatMessage.find(query).sort({ createdAt: -1 }).limit(50).populate("sender", "name profileImage").populate("replyTo", "body sender createdAt").lean();
    await ChatMessage.updateMany({ conversation: conversationId, createdAt: { $gte: currentParticipant.joinedAt }, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id }, deletedForEveryoneAt: null }, { $addToSet: { readBy: req.user._id } });
    req.app.get("io")?.to(`conversation:${conversationId}`).emit("messaging:read", { conversationId, userId: req.user._id, readAt: new Date() });
    res.json({ messages: messages.reverse(), hasMore: messages.length === 50 });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to load messages." }); }
};

const sendMessage = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
    if (!isValidId(conversationId)) return res.status(400).json({ message: "Invalid conversation ID." });
    if (!body || body.length > 10000) return res.status(400).json({ message: "Message must contain 1–10000 characters." });
    const conversation = await Conversation.findById(conversationId);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Conversation not found." });
    const otherParticipants = conversation.participants.filter((p) => String(p.user) !== String(req.user._id) && !p.leftAt);
    if (!otherParticipants.length) return res.status(403).json({ message: "There are no other active participants in this conversation." });
    if (conversation.type === "direct" && await isBlocked(req.user._id, otherParticipants[0].user)) return res.status(403).json({ message: "Messaging is unavailable for this conversation." });
    if (req.body.clientMessageId && (typeof req.body.clientMessageId !== "string" || req.body.clientMessageId.length > 100)) return res.status(400).json({ message: "Invalid client message ID." });
    if (req.body.replyTo) {
      if (!isValidId(req.body.replyTo)) return res.status(400).json({ message: "Invalid reply message ID." });
      if (!await ChatMessage.exists({ _id: req.body.replyTo, conversation: conversationId, deletedForEveryoneAt: null })) return res.status(404).json({ message: "Reply target not found in this conversation." });
    }
    if (req.body.clientMessageId) {
      const duplicate = await ChatMessage.findOne({ conversation: conversationId, sender: req.user._id, clientMessageId: req.body.clientMessageId }).populate("sender", "name profileImage").lean();
      if (duplicate) return res.status(200).json({ message: duplicate, duplicate: true });
    }
    const recipientIds = otherParticipants.map((p) => p.user);
    const message = await ChatMessage.create({ conversation: conversationId, sender: req.user._id, messageType: "text", body, clientMessageId: req.body.clientMessageId || undefined, replyTo: req.body.replyTo || null, deliveredTo: recipientIds });
    conversation.lastMessage = message._id;
    await conversation.save();
    const populated = await ChatMessage.findById(message._id).populate("sender", "name profileImage").lean();
    const io = req.app.get("io");
    if (io) {
      io.to(`conversation:${conversationId}`).emit("messaging:message", populated);
      for (const recipientId of recipientIds) io.to(`user:${recipientId}`).emit("notification:new-message", { conversationId, message: populated });
    }
    for (const recipientId of recipientIds) await notify({ recipient: recipientId, sender: req.user._id, type: conversation.type === "group" ? "group_message" : conversation.type === "community" ? "community_message" : "new_message", title: "New message", body: `${req.user.name || "A member"} sent a message.`, conversation: conversationId, message: message._id }, null).catch(() => {});
    return res.status(201).json({ message: populated });
  } catch (error) {
    if (error.code === 11000) return res.status(200).json({ duplicate: true, message: await ChatMessage.findOne({ conversation: req.params.conversationId, sender: req.user._id, clientMessageId: req.body.clientMessageId }).populate("sender", "name profileImage").lean() });
    console.error(error); return res.status(500).json({ message: "Unable to send message." });
  }
};

const editMessage = async (req, res) => {
  try {
    const { messageId } = req.params; const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
    if (!isValidId(messageId)) return res.status(400).json({ message: "Invalid message ID." });
    if (!body || body.length > 10000) return res.status(400).json({ message: "Message must contain 1–10000 characters." });
    const message = await ChatMessage.findOne({ _id: messageId, sender: req.user._id, deletedForEveryoneAt: null });
    if (!message) return res.status(404).json({ message: "Message not found." });
    const conversation = await Conversation.findById(message.conversation);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Message not found." });
    if (message.messageType !== "text") return res.status(400).json({ message: "Only text messages can be edited." });
    if (Date.now() - message.createdAt.getTime() > 15 * 60 * 1000) return res.status(403).json({ message: "Messages can only be edited within 15 minutes." });
    message.body = body; message.editedAt = new Date(); await message.save();
    const populated = await ChatMessage.findById(message._id).populate("sender", "name profileImage").lean();
    req.app.get("io")?.to(`conversation:${message.conversation}`).emit("messaging:message-updated", populated);
    res.json({ message: populated });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to edit message." }); }
};

const deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params; const mode = req.body?.mode || "me";
    if (!isValidId(messageId)) return res.status(400).json({ message: "Invalid message ID." });
    if (!["me", "everyone"].includes(mode)) return res.status(400).json({ message: "Delete mode must be me or everyone." });
    const message = await ChatMessage.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found." });
    const conversation = await Conversation.findById(message.conversation);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Message not found." });
    if (mode === "everyone") {
      if (String(message.sender) !== String(req.user._id)) return res.status(403).json({ message: "Only the sender can delete this message for everyone." });
      if (Date.now() - message.createdAt.getTime() > 60 * 60 * 1000) return res.status(403).json({ message: "Messages can only be deleted for everyone within one hour." });
      message.deletedForEveryoneAt = new Date();
    } else { message.deletedFor.addToSet(req.user._id); }
    await message.save();
    req.app.get("io")?.to(`conversation:${message.conversation}`).emit("messaging:message-deleted", { messageId, mode, userId: req.user._id });
    res.json({ message: "Message deleted." });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to delete message." }); }
};

const reactToMessage = async (req, res) => {
  try {
    const { messageId } = req.params; const emoji = typeof req.body.emoji === "string" ? req.body.emoji.trim() : "";
    if (!isValidId(messageId)) return res.status(400).json({ message: "Invalid message ID." });
    if (!emoji || [...emoji].length > 8) return res.status(400).json({ message: "Choose a valid reaction." });
    const message = await ChatMessage.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found." });
    const conversation = await Conversation.findById(message.conversation);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Message not found." });
    const existing = message.reactions.find((r) => String(r.user) === String(req.user._id));
    if (existing?.emoji === emoji) message.reactions = message.reactions.filter((r) => String(r.user) !== String(req.user._id));
    else if (existing) existing.emoji = emoji;
    else message.reactions.push({ user: req.user._id, emoji });
    await message.save();
    req.app.get("io")?.to(`conversation:${message.conversation}`).emit("messaging:reaction", { messageId, reactions: message.reactions });
    res.json({ reactions: message.reactions });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to update reaction." }); }
};


const blockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidId(userId)) return res.status(400).json({ message: "Invalid user ID." });
    if (String(userId) === String(req.user._id)) return res.status(400).json({ message: "You cannot block yourself." });
    if (!await User.exists({ _id: userId })) return res.status(404).json({ message: "User not found." });
    await Block.updateOne({ blocker: req.user._id, blockedUser: userId }, { $setOnInsert: { blocker: req.user._id, blockedUser: userId } }, { upsert: true });
    res.json({ message: "User blocked." });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to block user." }); }
};

const unblockUser = async (req, res) => {
  try {
    if (!isValidId(req.params.userId)) return res.status(400).json({ message: "Invalid user ID." });
    await Block.deleteOne({ blocker: req.user._id, blockedUser: req.params.userId });
    res.json({ message: "User unblocked." });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to unblock user." }); }
};

const reportMessage = async (req, res) => {
  try {
    const { messageId, conversationId, reason, description = "" } = req.body || {};
    if (!messageId && !conversationId) return res.status(400).json({ message: "A message or conversation is required." });
    if (messageId && !isValidId(messageId)) return res.status(400).json({ message: "Invalid message ID." });
    if (conversationId && !isValidId(conversationId)) return res.status(400).json({ message: "Invalid conversation ID." });
    if (!MessageReport.schema.path("reason").enumValues.includes(reason)) return res.status(400).json({ message: "Choose a valid report reason." });
    if (typeof description !== "string" || description.length > 2000) return res.status(400).json({ message: "Report description must be under 2000 characters." });
    let message = null; let conversation;
    if (messageId) { message = await ChatMessage.findById(messageId); if (!message) return res.status(404).json({ message: "Message not found." }); conversation = await Conversation.findById(message.conversation); }
    else conversation = await Conversation.findById(conversationId);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Conversation not found." });
    const reportedUser = message ? message.sender : conversation.participants.find((p) => String(p.user) !== String(req.user._id) && !p.leftAt)?.user;
    if (!reportedUser || String(reportedUser) === String(req.user._id)) return res.status(400).json({ message: "You cannot report yourself." });
    const report = await MessageReport.create({ reporter: req.user._id, reportedUser, message: message?._id, conversation: conversation._id, reason, description: description.trim() });
    res.status(201).json({ message: "Report submitted for review.", reportId: report._id });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to submit report." }); }
};


const searchMessages = async (req, res) => {
  try {
    const { conversationId } = req.params; const term = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!isValidId(conversationId)) return res.status(400).json({ message: "Invalid conversation ID." });
    if (term.length < 2 || term.length > 100) return res.status(400).json({ message: "Search must be between 2 and 100 characters." });
    const conversation = await Conversation.findById(conversationId); const participant = getParticipant(conversation, req.user._id);
    if (!participant) return res.status(404).json({ message: "Conversation not found." });
    const messages = await ChatMessage.find({ conversation: conversationId, createdAt: { $gte: participant.joinedAt }, body: { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }, deletedFor: { $ne: req.user._id }, deletedForEveryoneAt: null }).sort({ createdAt: -1 }).limit(50).populate("sender", "name profileImage").lean();
    res.json({ messages });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to search messages." }); }
};

const updateConversationPreference = async (req, res) => {
  try {
    const { conversationId } = req.params; const { action } = req.body || {};
    if (!isValidId(conversationId)) return res.status(400).json({ message: "Invalid conversation ID." });
    if (!["archive", "unarchive", "mute", "unmute"].includes(action)) return res.status(400).json({ message: "Invalid conversation action." });
    const conversation = await Conversation.findById(conversationId);
    if (!canAccessConversation(conversation, req.user._id)) return res.status(404).json({ message: "Conversation not found." });
    const field = ["archive", "unarchive"].includes(action) ? "archivedBy" : "mutedBy";
    const add = ["archive", "mute"].includes(action);
    await Conversation.updateOne({ _id: conversationId }, add ? { $addToSet: { [field]: req.user._id } } : { $pull: { [field]: req.user._id } });
    res.json({ message: `Conversation ${action}d successfully.` });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to update conversation settings." }); }
};

const forwardMessage = async (req, res) => {
  try {
    const { messageId } = req.params; const { conversationId } = req.body || {};
    if (![messageId, conversationId].every(isValidId)) return res.status(400).json({ message: "Valid message and destination conversation IDs are required." });
    const original = await ChatMessage.findById(messageId);
    if (!original || original.deletedForEveryoneAt) return res.status(404).json({ message: "Original message not found." });
    const source = await Conversation.findById(original.conversation); const destination = await Conversation.findById(conversationId);
    if (!canAccessConversation(source, req.user._id) || !canAccessConversation(destination, req.user._id)) return res.status(404).json({ message: "Source or destination conversation not found." });
    if (original.messageType !== "text") return res.status(400).json({ message: "Only text messages can be forwarded in this version." });
    const forwarded = await ChatMessage.create({ conversation: conversationId, sender: req.user._id, messageType: "text", body: original.body, forwardedFrom: original._id });
    destination.lastMessage = forwarded._id; await destination.save();
    const populated = await ChatMessage.findById(forwarded._id).populate("sender", "name profileImage").lean();
    req.app.get("io")?.to(`conversation:${conversationId}`).emit("messaging:message", populated);
    res.status(201).json({ message: populated });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to forward message." }); }
};

module.exports = {
  searchMessages,
  updateConversationPreference,
  forwardMessage,
  blockUser,
  unblockUser,
  reportMessage,
  sendMessageRequest,
  getReceivedRequests,
  getSentRequests,
  respondToRequest,
  startDirectConversation,
  listConversations,
  getMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  reactToMessage,
};