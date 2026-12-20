const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");
const { listSkills, startAssessment, submitAssessment, getMyAssessments } = require("../controllers/assessmentController");
router.use(protect);
router.get("/skills", listSkills);
router.get("/mine", getMyAssessments);
router.post("/start", startAssessment);
router.post("/:attemptId/submit", submitAssessment);
module.exports = router;
