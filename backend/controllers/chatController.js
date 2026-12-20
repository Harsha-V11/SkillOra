const mongoose = require("mongoose");
const Request = require("../models/Request");
const Message = require("../models/Message");

const isParticipant = (request, userId) =>
  request.sender.toString() === userId.toString() || request.receiver.toString() === userId.toString();

const getConversations = async (req, res) => {
  try {
    const requests = await Request.find({
      status: "accepted",
      $or: [{ sender: req.user._id }, { receiver: req.user._id }],
    }).populate("sender receiver", "name profileImage profession").sort({ updatedAt: -1 });

    const conversations = await Promise.all(requests.map(async (request) => {
      const other = request.sender._id.toString() === req.user._id.toString() ? request.receiver : request.sender;
      const lastMessage = await Message.findOne({ request: request._id }).sort({ createdAt: -1 }).lean();
      const unreadCount = await Message.countDocuments({ request: request._id, recipient: req.user._id, readAt: null });
      return {
        requestId: request._id,
        exchangeMode: request.exchangeMode || "teacher-learner",
        skill: request.requestedSkill || request.skill,
        otherUser: other,
        lastMessage,
        unreadCount,
      };
    }));
    res.json({ conversations });
  } catch (error) {
    console.error("Chat conversations error:", error);
    res.status(500).json({ message: "Unable to load conversations." });
  }
};

const getMessages = async (req, res) => {
  try {
    const { requestId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(requestId)) return res.status(400).json({ message: "Invalid conversation ID." });
    const request = await Request.findById(requestId);
    if (!request || request.status !== "accepted") return res.status(404).json({ message: "Accepted conversation not found." });
    if (!isParticipant(request, req.user._id)) return res.status(403).json({ message: "You cannot access this conversation." });

    const messages = await Message.find({ request: requestId }).sort({ createdAt: 1 }).limit(500).populate("sender", "name profileImage").lean();
    await Message.updateMany({ request: requestId, recipient: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
    res.json({ messages });
  } catch (error) {
    console.error("Chat messages error:", error);
    res.status(500).json({ message: "Unable to load messages." });
  }
};

const sendMessage = async (req, res) => {
  try {
    const { requestId } = req.params;
    const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
    if (!mongoose.Types.ObjectId.isValid(requestId)) return res.status(400).json({ message: "Invalid conversation ID." });
    if (!body || body.length > 4000) return res.status(400).json({ message: "Message must contain 1–4000 characters." });

    const request = await Request.findById(requestId);
    if (!request || request.status !== "accepted") return res.status(404).json({ message: "You can only message users with an accepted request." });
    if (!isParticipant(request, req.user._id)) return res.status(403).json({ message: "You are not part of this conversation." });
    const recipient = request.sender.toString() === req.user._id.toString() ? request.receiver : request.sender;
    const message = await Message.create({ request: request._id, sender: req.user._id, recipient, body });
    const populated = await Message.findById(message._id).populate("sender", "name profileImage").lean();

    const io = req.app.get("io");
    if (io) io.to(`conversation:${requestId}`).emit("chat:message", populated);
    if (io) io.to(`user:${recipient}`).emit("notification:new-message", { requestId, message: populated });
    res.status(201).json({ message: populated });
  } catch (error) {
    console.error("Send chat message error:", error);
    res.status(500).json({ message: "Unable to send message." });
  }
};

module.exports = { getConversations, getMessages, sendMessage };
