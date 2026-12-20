const mongoose = require("mongoose");
const User = require("../models/User");
const Block = require("../models/Block");
const Conversation = require("../models/Conversation");
const Community = require("../models/Community");
const CommunityMembershipRequest = require("../models/CommunityMembershipRequest");
const ModerationLog = require("../models/ModerationLog");

const validId = mongoose.Types.ObjectId.isValid;
const activeMember = (conversation, userId) => conversation?.participants.find((p) => String(p.user) === String(userId) && !p.leftAt);
const isStaff = (conversation, userId) => ["admin", "moderator"].includes(activeMember(conversation, userId)?.role);
const logAction = (data) => ModerationLog.create(data).catch((e) => console.error("Moderation log failed:", e.message));

const createGroup = async (req, res) => {
  try {
    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
    const memberIds = Array.isArray(req.body.memberIds) ? [...new Set(req.body.memberIds.map(String))] : [];
    if (title.length < 2 || title.length > 100) return res.status(400).json({ message: "Group name must be 2–100 characters." });
    if (description.length > 1000) return res.status(400).json({ message: "Description is too long." });
    if (memberIds.length > 49 || memberIds.some((id) => !validId(id))) return res.status(400).json({ message: "Choose up to 49 valid members." });
    if (memberIds.includes(String(req.user._id))) return res.status(400).json({ message: "You are already added as the group creator." });
    const users = memberIds.length ? await User.find({ _id: { $in: memberIds } }).select("_id") : [];
    if (users.length !== memberIds.length) return res.status(404).json({ message: "One or more selected members do not exist." });
    const blocked = memberIds.length ? await Block.findOne({ $or: [{ blocker: req.user._id, blockedUser: { $in: memberIds } }, { blocker: { $in: memberIds }, blockedUser: req.user._id }] }) : null;
    if (blocked) return res.status(403).json({ message: "A selected member is blocked. Remove them before creating the group." });
    const conversation = await Conversation.create({ type: "group", title, description, createdBy: req.user._id, visibility: "private", participants: [{ user: req.user._id, role: "admin" }, ...memberIds.map((user) => ({ user, role: "member" }))] });
    res.status(201).json({ group: conversation });
  } catch (e) { console.error(e); res.status(e.code === 11000 ? 409 : 500).json({ message: "Unable to create group." }); }
};

const listGroups = async (req, res) => {
  try {
    const groups = await Conversation.find({ type: "group", participants: { $elemMatch: { user: req.user._id, leftAt: null } }, archivedBy: { $ne: req.user._id } }).populate("participants.user", "name profileImage").populate("lastMessage").sort({ updatedAt: -1 }).lean();
    res.json({ groups });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to load groups." }); }
};

const addGroupMember = async (req, res) => {
  try {
    const { conversationId, userId } = req.params;
    if (![conversationId, userId].every(validId)) return res.status(400).json({ message: "Invalid group or user ID." });
    const conversation = await Conversation.findOne({ _id: conversationId, type: "group" });
    if (!conversation) return res.status(404).json({ message: "Group not found." });
    if (!isStaff(conversation, req.user._id)) return res.status(403).json({ message: "Only group admins and moderators can invite members." });
    if (conversation.participants.some((p) => String(p.user) === String(userId) && !p.leftAt)) return res.status(409).json({ message: "User is already a group member." });
    if (conversation.participants.filter((p) => !p.leftAt).length >= 50) return res.status(409).json({ message: "Group has reached its 50-member limit." });
    if (!await User.exists({ _id: userId })) return res.status(404).json({ message: "User not found." });
    if (await Block.findOne({ $or: [{ blocker: req.user._id, blockedUser: userId }, { blocker: userId, blockedUser: req.user._id }] })) return res.status(403).json({ message: "You cannot add a user who is blocked by either participant." });
    const previous = conversation.participants.find((p) => String(p.user) === String(userId));
    if (previous) { previous.leftAt = null; previous.joinedAt = new Date(); previous.role = "member"; }
    else conversation.participants.push({ user: userId, role: "member", joinedAt: new Date() });
    await conversation.save();
    res.json({ group: conversation });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to add group member." }); }
};

const removeGroupMember = async (req, res) => {
  try {
    const { conversationId, userId } = req.params;
    if (![conversationId, userId].every(validId)) return res.status(400).json({ message: "Invalid group or user ID." });
    const conversation = await Conversation.findOne({ _id: conversationId, type: "group" });
    if (!conversation) return res.status(404).json({ message: "Group not found." });
    const selfLeave = String(req.user._id) === String(userId);
    if (!selfLeave && !isStaff(conversation, req.user._id)) return res.status(403).json({ message: "You cannot remove this member." });
    const target = activeMember(conversation, userId);
    if (!target) return res.status(404).json({ message: "Active member not found." });
    if (target.role === "admin" && conversation.participants.filter((p) => !p.leftAt && p.role === "admin").length <= 1) return res.status(409).json({ message: "Transfer administrator access before removing the last admin." });
    if (!selfLeave && target.role === "admin" && activeMember(conversation, req.user._id)?.role !== "admin") return res.status(403).json({ message: "Moderators cannot remove administrators." });
    target.leftAt = new Date(); await conversation.save();
    await logAction({ moderator: req.user._id, action: "user_removed", conversation: conversation._id, targetUser: userId, details: selfLeave ? "Member left group" : "Member removed from group" });
    res.json({ message: selfLeave ? "You left the group." : "Member removed." });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to remove group member." }); }
};

const changeGroupRole = async (req, res) => {
  try {
    const { conversationId, userId } = req.params; const { role } = req.body || {};
    if (![conversationId, userId].every(validId)) return res.status(400).json({ message: "Invalid group or user ID." });
    if (!["member", "moderator", "admin"].includes(role)) return res.status(400).json({ message: "Invalid group role." });
    const conversation = await Conversation.findOne({ _id: conversationId, type: "group" });
    if (!conversation) return res.status(404).json({ message: "Group not found." });
    if (activeMember(conversation, req.user._id)?.role !== "admin") return res.status(403).json({ message: "Only an administrator can change group roles." });
    const target = activeMember(conversation, userId); if (!target) return res.status(404).json({ message: "Active member not found." });
    if (target.role === "admin" && role !== "admin" && conversation.participants.filter((p) => !p.leftAt && p.role === "admin").length <= 1) return res.status(409).json({ message: "Promote another administrator before changing the last admin's role." });
    target.role = role; await conversation.save();
    await logAction({ moderator: req.user._id, action: "role_changed", conversation: conversation._id, targetUser: userId, details: `Role changed to ${role}` });
    res.json({ group: conversation });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to change group role." }); }
};

const createCommunity = async (req, res) => {
  let session;
  try {
    session = await mongoose.startSession();
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const category = typeof req.body.category === "string" ? req.body.category.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
    const rules = Array.isArray(req.body.rules) ? req.body.rules : [];
    const maxMembers = Number(req.body.maxMembers || 10000);
    if (name.length < 3 || name.length > 80 || !category || category.length > 60 || description.length > 1000) return res.status(400).json({ message: "Enter a valid community name, category and description." });
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 100000) return res.status(400).json({ message: "Community size must be between 2 and 100000." });
    if (rules.length > 20 || rules.some((r) => typeof r !== "string" || !r.trim() || r.length > 300)) return res.status(400).json({ message: "A community can have up to 20 rules, each no longer than 300 characters." });
    const communityId = new mongoose.Types.ObjectId(); const conversationId = new mongoose.Types.ObjectId();
    let community;
    await session.withTransaction(async () => {
      const docs = await Community.create([{ _id: communityId, name, category, description, rules, maxMembers, createdBy: req.user._id, conversation: conversationId, membershipApproval: req.body.membershipApproval !== false }], { session });
      community = docs[0];
      await Conversation.create([{ _id: conversationId, type: "community", community: communityId, title: name, description, createdBy: req.user._id, visibility: "public", participants: [{ user: req.user._id, role: "admin" }] }], { session });
    });
    res.status(201).json({ community });
  } catch (e) { console.error(e); res.status(e.code === 11000 ? 409 : 500).json({ message: e.code === 11000 ? "A community with that name already exists." : "Unable to create community." }); }
  finally { if (session) await session.endSession(); }
};

const listCommunities = async (req, res) => {
  try {
    const { search = "", category = "" } = req.query;
    const filter = { status: "active" };
    if (category) filter.category = String(category).slice(0, 60);
    if (search) filter.name = { $regex: String(search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const communities = await Community.find(filter).select("name description category image memberCount maxMembers membershipApproval createdAt conversation").sort({ memberCount: -1, createdAt: -1 }).limit(100).lean();
    res.json({ communities });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to load communities." }); }
};

const joinCommunity = async (req, res) => {
  try {
    if (!validId(req.params.communityId)) return res.status(400).json({ message: "Invalid community ID." });
    const community = await Community.findOne({ _id: req.params.communityId, status: "active" });
    if (!community) return res.status(404).json({ message: "Community not found." });
    const conversation = await Conversation.findById(community.conversation);
    if (activeMember(conversation, req.user._id)) return res.status(409).json({ message: "You are already a member." });
    if (community.memberCount >= community.maxMembers) return res.status(409).json({ message: "Community has reached its member limit." });
    if (!community.membershipApproval) {
      const old = conversation.participants.find((p) => String(p.user) === String(req.user._id));
      if (old) { old.leftAt = null; old.joinedAt = new Date(); old.role = "member"; } else conversation.participants.push({ user: req.user._id, role: "member", joinedAt: new Date() });
      await conversation.save(); await Community.updateOne({ _id: community._id }, { $inc: { memberCount: 1 } });
      return res.status(200).json({ status: "approved", message: "You joined the community." });
    }
    const request = await CommunityMembershipRequest.create({ community: community._id, user: req.user._id });
    res.status(201).json({ status: "pending", request, message: "Join request sent for moderator approval." });
  } catch (e) { console.error(e); res.status(e.code === 11000 ? 409 : 500).json({ message: e.code === 11000 ? "Your join request is already pending." : "Unable to join community." }); }
};

const listJoinRequests = async (req, res) => {
  try {
    if (!validId(req.params.communityId)) return res.status(400).json({ message: "Invalid community ID." });
    const community = await Community.findById(req.params.communityId);
    const conversation = community && await Conversation.findById(community.conversation);
    if (!community || !isStaff(conversation, req.user._id)) return res.status(403).json({ message: "Only community admins and moderators can view join requests." });
    const requests = await CommunityMembershipRequest.find({ community: community._id, status: "pending" }).populate("user", "name profileImage profession").sort({ createdAt: 1 }).lean();
    res.json({ requests });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to load join requests." }); }
};

const respondJoinRequest = async (req, res) => {
  try {
    const { communityId, requestId } = req.params; const { action } = req.body || {};
    if (![communityId, requestId].every(validId)) return res.status(400).json({ message: "Invalid community or request ID." });
    if (!["approve", "reject"].includes(action)) return res.status(400).json({ message: "Action must be approve or reject." });
    const community = await Community.findById(communityId); const conversation = community && await Conversation.findById(community.conversation);
    if (!community || !isStaff(conversation, req.user._id)) return res.status(403).json({ message: "Only community admins and moderators can respond." });
    const request = await CommunityMembershipRequest.findOne({ _id: requestId, community: communityId, status: "pending" });
    if (!request) return res.status(404).json({ message: "Pending join request not found." });
    if (action === "approve" && community.memberCount >= community.maxMembers) return res.status(409).json({ message: "Community has reached its member limit." });
    request.status = action === "approve" ? "approved" : "rejected"; request.respondedBy = req.user._id; request.respondedAt = new Date(); await request.save();
    if (action === "approve") {
      const old = conversation.participants.find((p) => String(p.user) === String(request.user));
      if (old) { old.leftAt = null; old.joinedAt = new Date(); old.role = "member"; } else conversation.participants.push({ user: request.user, role: "member", joinedAt: new Date() });
      await conversation.save(); await Community.updateOne({ _id: community._id }, { $inc: { memberCount: 1 } });
    }
    await logAction({ moderator: req.user._id, action: action === "approve" ? "member_approved" : "member_rejected", community: community._id, targetUser: request.user });
    res.json({ message: action === "approve" ? "Member approved." : "Join request rejected." });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to process join request." }); }
};


const listMyCommunities = async (req, res) => {
  try {
    const conversations = await Conversation.find({ type: "community", participants: { $elemMatch: { user: req.user._id, leftAt: null } } }).populate("community", "name category description memberCount").populate("participants.user", "name profileImage").populate("lastMessage").sort({ updatedAt: -1 }).lean();
    res.json({ communities: conversations.map((c) => ({ ...c, title: c.community?.name || c.title, isCommunity: true })) });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to load your communities." }); }
};


const removeCommunityMember = async (req, res) => {
  try {
    const { communityId, userId } = req.params;
    if (![communityId, userId].every(validId)) return res.status(400).json({ message: "Invalid community or user ID." });
    const community = await Community.findById(communityId); const conversation = community && await Conversation.findById(community.conversation);
    if (!community) return res.status(404).json({ message: "Community not found." });
    const selfLeave = String(req.user._id) === String(userId);
    if (!selfLeave && !isStaff(conversation, req.user._id)) return res.status(403).json({ message: "You cannot remove this member." });
    const target = activeMember(conversation, userId); if (!target) return res.status(404).json({ message: "Active member not found." });
    if (target.role === "admin" && conversation.participants.filter((p) => !p.leftAt && p.role === "admin").length <= 1) return res.status(409).json({ message: "Transfer administrator access before removing the last admin." });
    if (!selfLeave && target.role === "admin" && activeMember(conversation, req.user._id)?.role !== "admin") return res.status(403).json({ message: "Moderators cannot remove administrators." });
    target.leftAt = new Date(); await conversation.save(); await Community.updateOne({ _id: community._id, memberCount: { $gt: 1 } }, { $inc: { memberCount: -1 } });
    await logAction({ moderator: req.user._id, action: "user_removed", community: community._id, conversation: conversation._id, targetUser: userId, details: selfLeave ? "Member left community" : "Member removed from community" });
    res.json({ message: selfLeave ? "You left the community." : "Member removed." });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to remove community member." }); }
};

const changeCommunityRole = async (req, res) => {
  try {
    const { communityId, userId } = req.params; const { role } = req.body || {};
    if (![communityId, userId].every(validId)) return res.status(400).json({ message: "Invalid community or user ID." });
    if (!["member", "moderator", "admin"].includes(role)) return res.status(400).json({ message: "Invalid community role." });
    const community = await Community.findById(communityId); const conversation = community && await Conversation.findById(community.conversation);
    if (!community) return res.status(404).json({ message: "Community not found." });
    if (activeMember(conversation, req.user._id)?.role !== "admin") return res.status(403).json({ message: "Only a community administrator can change roles." });
    const target = activeMember(conversation, userId); if (!target) return res.status(404).json({ message: "Active member not found." });
    if (target.role === "admin" && role !== "admin" && conversation.participants.filter((p) => !p.leftAt && p.role === "admin").length <= 1) return res.status(409).json({ message: "Promote another administrator before changing the last admin's role." });
    target.role = role; await conversation.save();
    await logAction({ moderator: req.user._id, action: "role_changed", community: community._id, conversation: conversation._id, targetUser: userId, details: `Role changed to ${role}` });
    res.json({ community, conversation });
  } catch (e) { console.error(e); res.status(500).json({ message: "Unable to change community role." }); }
};

module.exports = { removeCommunityMember, changeCommunityRole, listMyCommunities, createGroup, listGroups, addGroupMember, removeGroupMember, changeGroupRole, createCommunity, listCommunities, joinCommunity, listJoinRequests, respondJoinRequest };
