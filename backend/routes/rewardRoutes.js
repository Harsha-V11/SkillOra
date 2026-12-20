const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");
const { getSummary, getLeaderboard } = require("../controllers/rewardController");
router.use(protect);
router.get("/summary", getSummary);
router.get("/leaderboard", getLeaderboard);
module.exports = router;
