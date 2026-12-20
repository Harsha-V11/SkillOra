const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");
const { listNotifications, markNotificationRead, markAllNotificationsRead } = require("../controllers/notificationController");
router.use(protect);
router.get("/", listNotifications);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:notificationId/read", markNotificationRead);
module.exports = router;
