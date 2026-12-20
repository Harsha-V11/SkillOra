const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: "", trim: true, maxlength: 1000 },
  completed: { type: Boolean, default: false },
  completedAt: { type: Date, default: null },
}, { _id: true });

const stageSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: "", trim: true, maxlength: 1000 },
  tasks: { type: [taskSchema], default: [] },
}, { _id: true });

const roadmapSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  skill: { type: String, required: true, trim: true, maxlength: 100 },
  currentLevel: { type: String, enum: ["beginner", "intermediate", "advanced"], default: "beginner" },
  goal: { type: String, trim: true, maxlength: 500, default: "Build practical confidence" },
  targetWeeks: { type: Number, min: 1, max: 52, default: 6 },
  stages: { type: [stageSchema], default: [] },
  source: { type: String, enum: ["ai", "built-in"], default: "built-in" },
  status: { type: String, enum: ["active", "completed", "archived"], default: "active" },
}, { timestamps: true });

module.exports = mongoose.model("Roadmap", roadmapSchema);
