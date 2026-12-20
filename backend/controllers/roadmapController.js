const mongoose = require("mongoose");
const Roadmap = require("../models/Roadmap");
const { generateRoadmap } = require("../services/roadmapService");
const { awardXp } = require("../services/rewardService");

const getMyRoadmaps = async (req, res) => {
  try {
    const roadmaps = await Roadmap.find({ user: req.user._id, status: { $ne: "archived" } }).sort({ updatedAt: -1 }).lean();
    res.json({ roadmaps });
  } catch (error) { res.status(500).json({ message: "Unable to load roadmaps." }); }
};

const createRoadmap = async (req, res) => {
  try {
    const skill = typeof req.body.skill === "string" ? req.body.skill.trim() : "";
    const goal = typeof req.body.goal === "string" ? req.body.goal.trim() : "Build practical confidence";
    const level = req.body.level || "beginner";
    const weeks = Number(req.body.targetWeeks || 6);
    if (!skill || skill.length > 100) return res.status(400).json({ message: "Skill is required (maximum 100 characters)." });
    if (!goal || goal.length > 500) return res.status(400).json({ message: "Goal must be 1–500 characters." });
    if (!["beginner", "intermediate", "advanced"].includes(level)) return res.status(400).json({ message: "Choose a valid experience level." });
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return res.status(400).json({ message: "Target duration must be between 1 and 52 weeks." });
    const { stages, source } = await generateRoadmap({ skill, level, goal, weeks });
    const roadmap = await Roadmap.create({ user: req.user._id, skill, currentLevel: level, goal, targetWeeks: weeks, stages, source });
    res.status(201).json({ roadmap });
  } catch (error) { console.error("Create roadmap error:", error); res.status(500).json({ message: "Unable to create roadmap." }); }
};

const updateTask = async (req, res) => {
  try {
    const { roadmapId, stageId, taskId } = req.params;
    if (![roadmapId, stageId, taskId].every(mongoose.Types.ObjectId.isValid)) return res.status(400).json({ message: "Invalid roadmap task identifier." });
    if (typeof req.body.completed !== "boolean") return res.status(400).json({ message: "Task completion must be true or false." });
    const roadmap = await Roadmap.findOne({ _id: roadmapId, user: req.user._id });
    if (!roadmap || roadmap.status === "archived") return res.status(404).json({ message: "Roadmap not found." });
    const stage = roadmap.stages.id(stageId);
    const task = stage?.tasks.id(taskId);
    if (!task) return res.status(404).json({ message: "Roadmap task not found." });
    const wasCompleted = task.completed;
    task.completed = req.body.completed;
    task.completedAt = req.body.completed ? (task.completedAt || new Date()) : null;
    const allTasks = roadmap.stages.flatMap((item) => item.tasks);
    roadmap.status = allTasks.every((item) => item._id.toString() === taskId ? req.body.completed : item.completed) ? "completed" : "active";
    await roadmap.save();
    let xpAwarded = false;
    if (!wasCompleted && req.body.completed) {
      try {
        const reward = await awardXp({ userId: req.user._id, points: 30, reason: "Completed a roadmap milestone", sourceKey: `roadmap-task:${taskId}`, metadata: { roadmapId, skill: roadmap.skill } });
        xpAwarded = Boolean(reward);
      } catch (rewardError) {
        console.error("Roadmap task saved but XP award failed:", rewardError.message);
      }
    }
    res.json({ roadmap, xpAwarded });
  } catch (error) { console.error("Update roadmap task error:", error); res.status(500).json({ message: "Unable to update roadmap task." }); }
};

const archiveRoadmap = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Invalid roadmap ID." });
    const roadmap = await Roadmap.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { status: "archived" }, { new: true });
    if (!roadmap) return res.status(404).json({ message: "Roadmap not found." });
    res.json({ roadmap });
  } catch (error) { res.status(500).json({ message: "Unable to archive roadmap." }); }
};

module.exports = { getMyRoadmaps, createRoadmap, updateTask, archiveRoadmap };
