const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const ChatMessage = require("../models/ChatMessage");
const MessageRequest = require("../models/MessageRequest");
const Community = require("../models/Community");
const CommunityMembershipRequest = require("../models/CommunityMembershipRequest");
const Block = require("../models/Block");
const MessageReport = require("../models/MessageReport");
const Roadmap = require("../models/Roadmap");

const id = () => new mongoose.Types.ObjectId();
const valid = async (doc) => doc.validate();
const invalid = async (doc) => assert.rejects(() => doc.validate());

test("direct conversations require exactly two active members and private visibility", async () => {
  const a = id(); const b = id();
  await valid(new Conversation({ type: "direct", directKey: [String(a), String(b)].sort().join("_"), createdBy: a, visibility: "private", participants: [{ user: a }, { user: b }] }));
  await invalid(new Conversation({ type: "direct", directKey: "bad", createdBy: a, visibility: "public", participants: [{ user: a }] }));
});

test("group/community creators must be admins and active participants cannot duplicate", async () => {
  const admin = id(); const member = id();
  await valid(new Conversation({ type: "group", title: "Study", createdBy: admin, visibility: "private", participants: [{ user: admin, role: "admin" }, { user: member }] }));
  await invalid(new Conversation({ type: "group", title: "Study", createdBy: admin, visibility: "private", participants: [{ user: admin, role: "member" }] }));
  await invalid(new Conversation({ type: "group", title: "Study", createdBy: admin, visibility: "private", participants: [{ user: admin, role: "admin" }, { user: admin, role: "member" }] }));
});

test("community conversations require a community reference and public visibility", async () => {
  const admin = id();
  await valid(new Conversation({ type: "community", community: id(), title: "Python", createdBy: admin, visibility: "public", participants: [{ user: admin, role: "admin" }] }));
  await invalid(new Conversation({ type: "community", title: "Python", createdBy: admin, visibility: "private", participants: [{ user: admin, role: "admin" }] }));
});

test("messages must contain text or attachments", async () => {
  const a = id(); const conversation = id();
  await valid(new ChatMessage({ conversation, sender: a, body: "Hello" }));
  await invalid(new ChatMessage({ conversation, sender: a, body: "  " }));
});

test("message requests reject self-messaging and accepted requests without conversations", async () => {
  const a = id(); const b = id();
  await valid(new MessageRequest({ sender: a, recipient: b, pairKey: "pair", initialMessage: "Hi" }));
  await invalid(new MessageRequest({ sender: a, recipient: a, pairKey: "self", initialMessage: "Hi" }));
  await invalid(new MessageRequest({ sender: a, recipient: b, pairKey: "pair", initialMessage: "Hi", status: "accepted" }));
});

test("blocks cannot target the same user", async () => {
  const a = id();
  await invalid(new Block({ blocker: a, blockedUser: a }));
});

test("reports require a reason and message or conversation reference", async () => {
  const a = id(); const b = id();
  await valid(new MessageReport({ reporter: a, reportedUser: b, message: id(), reason: "spam" }));
  await invalid(new MessageReport({ reporter: a, reportedUser: b, reason: "spam" }));
  await invalid(new MessageReport({ reporter: a, reportedUser: a, conversation: id(), reason: "spam" }));
});

test("community join requests have required community and user references", async () => {
  await valid(new CommunityMembershipRequest({ community: id(), user: id() }));
  await invalid(new CommunityMembershipRequest({ community: id() }));
});

test("roadmaps enforce valid levels and target duration", async () => {
  const user = id();
  await valid(new Roadmap({ user, skill: "Python", currentLevel: "beginner", targetWeeks: 6, stages: [{ title: "Basics", tasks: [{ title: "Learn syntax" }] }] }));
  await invalid(new Roadmap({ user, skill: "Python", currentLevel: "expert", targetWeeks: 6 }));
  await invalid(new Roadmap({ user, skill: "Python", currentLevel: "beginner", targetWeeks: 100 }));
});

test("community model validates required name, category and owner", async () => {
  await valid(new Community({ name: "Python Learners", category: "Technology", createdBy: id(), conversation: id() }));
  await invalid(new Community({ name: "x", category: "Technology", createdBy: id(), conversation: id() }));
});

test("built-in roadmap generator returns actionable stages when no AI key is configured", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const { generateRoadmap } = require("../services/roadmapService");
    const result = await generateRoadmap({ skill: "Photography", level: "beginner", goal: "Shoot portraits", weeks: 4 });
    assert.equal(result.source, "built-in");
    assert.equal(result.stages.length, 4);
    assert.ok(result.stages.every((stage) => stage.tasks.length > 0));
  } finally {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});
