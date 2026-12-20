const mongoose = require("mongoose");

const assessmentAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  skill: { type: String, required: true, trim: true, maxlength: 100 },
  questions: [{
    questionId: { type: String, required: true },
    prompt: { type: String, required: true },
    options: [{ type: String }],
    correctIndex: { type: Number, required: true, select: false },
    explanation: { type: String, default: "", select: false },
  }],
  answers: [{ questionId: String, selectedIndex: Number, isCorrect: Boolean }],
  score: { type: Number, min: 0, max: 100, default: null },
  passed: { type: Boolean, default: false },
  completedAt: { type: Date, default: null },
  xpAwarded: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model("AssessmentAttempt", assessmentAttemptSchema);
