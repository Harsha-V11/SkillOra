const mongoose = require("mongoose");
const AssessmentAttempt = require("../models/AssessmentAttempt");
const bank = require("../data/assessmentQuestions");
const { awardXp } = require("../services/rewardService");

const slug = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "").trim();
const listSkills = async (req, res) => res.json({ skills: Object.keys(bank).map((key) => key[0].toUpperCase() + key.slice(1)) });

const startAssessment = async (req, res) => {
  try {
    const skill = typeof req.body.skill === "string" ? req.body.skill.trim() : "";
    const questions = bank[slug(skill)];
    if (!questions) return res.status(400).json({ message: "No assessment is available for this skill yet." });
    const selected = [...questions].sort(() => Math.random() - 0.5).slice(0, Math.min(8, questions.length));
    const attempt = await AssessmentAttempt.create({
      user: req.user._id,
      skill,
      questions: selected.map((q, index) => ({ questionId: `${slug(skill)}-${Date.now()}-${index}`, prompt: q[0], options: q[1], correctIndex: q[2], explanation: q[3] })),
    });
    res.status(201).json({ attemptId: attempt._id, skill, questions: attempt.questions.map((q) => ({ questionId: q.questionId, prompt: q.prompt, options: q.options })) });
  } catch (error) { console.error("Start assessment error:", error); res.status(500).json({ message: "Unable to start assessment." }); }
};

const submitAssessment = async (req, res) => {
  try {
    const { attemptId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(attemptId)) return res.status(400).json({ message: "Invalid assessment attempt." });
    if (!Array.isArray(req.body.answers)) return res.status(400).json({ message: "Answers must be an array." });
    const attempt = await AssessmentAttempt.findOne({ _id: attemptId, user: req.user._id }).select("+questions.correctIndex +questions.explanation");
    if (!attempt) return res.status(404).json({ message: "Assessment attempt not found." });
    if (attempt.completedAt) return res.status(409).json({ message: "This assessment has already been submitted." });
    const submitted = new Map();
    for (const answer of req.body.answers) {
      if (!answer || typeof answer.questionId !== "string" || !Number.isInteger(answer.selectedIndex)) return res.status(400).json({ message: "Each answer must include a question ID and selected option index." });
      if (submitted.has(answer.questionId)) return res.status(400).json({ message: "Duplicate answers are not allowed." });
      submitted.set(answer.questionId, answer.selectedIndex);
    }
    const validIds = new Set(attempt.questions.map((q) => q.questionId));
    if ([...submitted.keys()].some((id) => !validIds.has(id))) return res.status(400).json({ message: "An answer does not belong to this assessment." });
    const answers = attempt.questions.map((q) => {
      const selectedIndex = submitted.has(q.questionId) ? submitted.get(q.questionId) : -1;
      const validIndex = Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < q.options.length;
      return { questionId: q.questionId, selectedIndex: validIndex ? selectedIndex : -1, isCorrect: validIndex && selectedIndex === q.correctIndex };
    });
    const correct = answers.filter((a) => a.isCorrect).length;
    const score = Math.round((correct / attempt.questions.length) * 100);
    attempt.answers = answers;
    attempt.score = score;
    attempt.passed = score >= 70;
    attempt.completedAt = new Date();
    if (attempt.passed) {
      const reward = await awardXp({ userId: req.user._id, points: 100, reason: `Passed ${attempt.skill} assessment`, sourceKey: `assessment-pass:${attempt._id}`, metadata: { attemptId: attempt._id, skill: attempt.skill, score } });
      attempt.xpAwarded = reward ? 100 : 0;
    }
    await attempt.save();
    const review = attempt.questions.map((q) => ({ questionId: q.questionId, correctIndex: q.correctIndex, explanation: q.explanation, isCorrect: answers.find((a) => a.questionId === q.questionId)?.isCorrect || false }));
    res.json({ score, correct, total: attempt.questions.length, passed: attempt.passed, xpAwarded: attempt.xpAwarded, review });
  } catch (error) { console.error("Submit assessment error:", error); res.status(500).json({ message: "Unable to submit assessment." }); }
};

const getMyAssessments = async (req, res) => {
  try {
    const attempts = await AssessmentAttempt.find({ user: req.user._id, completedAt: { $ne: null } }).select("skill score passed completedAt xpAwarded createdAt").sort({ completedAt: -1 }).limit(50).lean();
    res.json({ attempts });
  } catch (error) { res.status(500).json({ message: "Unable to load assessment history." }); }
};

module.exports = { listSkills, startAssessment, submitAssessment, getMyAssessments };
