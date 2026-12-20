const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");
const { getMyRoadmaps, createRoadmap, updateTask, archiveRoadmap } = require("../controllers/roadmapController");
router.use(protect);
router.get("/", getMyRoadmaps);
router.post("/", createRoadmap);
router.patch("/:roadmapId/stages/:stageId/tasks/:taskId", updateTask);
router.patch("/:id/archive", archiveRoadmap);
module.exports = router;
