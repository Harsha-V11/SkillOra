const mongoose = require("mongoose");
const Notification = require("../models/Notification");

const listNotifications = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(limit).populate("sender", "name profileImage").lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to load notifications." }); }
};

const markNotificationRead = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.notificationId)) return res.status(400).json({ message: "Invalid notification ID." });
    const notification = await Notification.findOneAndUpdate({ _id: req.params.notificationId, recipient: req.user._id }, { isRead: true, readAt: new Date() }, { new: true });
    if (!notification) return res.status(404).json({ message: "Notification not found." });
    res.json({ notification });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to update notification." }); }
};

const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany({ recipient: req.user._id, isRead: false }, { isRead: true, readAt: new Date() });
    res.json({ message: "All notifications marked as read." });
  } catch (error) { console.error(error); res.status(500).json({ message: "Unable to update notifications." }); }
};

module.exports = { listNotifications, markNotificationRead, markAllNotificationsRead };
