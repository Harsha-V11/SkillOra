const XpTransaction = require("../models/XpTransaction");
const AssessmentAttempt = require("../models/AssessmentAttempt");
const Roadmap = require("../models/Roadmap");
const Session = require("../models/Session");

const levelFor = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
const badgeCatalog = [
  { id: "first-steps", name: "First Steps", description: "Earn your first 50 XP.", threshold: 50 },
  { id: "consistent-learner", name: "Consistent Learner", description: "Earn 250 XP.", threshold: 250 },
  { id: "skill-builder", name: "Skill Builder", description: "Earn 500 XP.", threshold: 500 },
  { id: "knowledge-sharer", name: "Knowledge Sharer", description: "Earn 1000 XP.", threshold: 1000 },
];

const getSummary = async (req, res) => {
  try {
    const [aggregate, recent, passedAssessments, completedSessions, completedTasks] = await Promise.all([
      XpTransaction.aggregate([{ $match: { user: req.user._id } }, { $group: { _id: null, total: { $sum: "$points" } } }]),
      XpTransaction.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(12).lean(),
      AssessmentAttempt.countDocuments({ user: req.user._id, passed: true }),
      Session.countDocuments({ $or: [{ teacher: req.user._id }, { student: req.user._id }], status: "completed" }),
      Roadmap.aggregate([{ $match: { user: req.user._id } }, { $unwind: "$stages" }, { $unwind: "$stages.tasks" }, { $match: { "stages.tasks.completed": true } }, { $count: "total" }]),
    ]);
    const xp = aggregate[0]?.total || 0;
    const level = levelFor(xp);
    const nextLevelXp = level * level * 100;
    const previousLevelXp = (level - 1) * (level - 1) * 100;
    res.json({
      xp, level, xpIntoLevel: xp - previousLevelXp, xpForNextLevel: nextLevelXp - previousLevelXp,
      badges: badgeCatalog.filter((badge) => xp >= badge.threshold),
      nextBadges: badgeCatalog.filter((badge) => xp < badge.threshold),
      stats: { passedAssessments, completedSessions, completedRoadmapTasks: completedTasks[0]?.total || 0 },
      recent,
    });
  } catch (error) { console.error("Reward summary error:", error); res.status(500).json({ message: "Unable to load rewards." }); }
};

const getLeaderboard = async (req, res) => {
  try {
    const leaders = await XpTransaction.aggregate([
      { $group: { _id: "$user", xp: { $sum: "$points" } } },
      { $sort: { xp: -1, _id: 1 } }, { $limit: 50 },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "profile" } },
      { $unwind: "$profile" },
      { $project: { xp: 1, name: "$profile.name", profession: "$profile.profession", profileImage: "$profile.profileImage" } },
    ]);
    res.json({ leaderboard: leaders.map((item, index) => ({ rank: index + 1, ...item, level: levelFor(item.xp), isMe: item._id.toString() === req.user._id.toString() })) });
  } catch (error) { console.error("Leaderboard error:", error); res.status(500).json({ message: "Unable to load leaderboard." }); }
};
module.exports = { getSummary, getLeaderboard };
