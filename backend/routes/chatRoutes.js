const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");
const { getConversations, getMessages, sendMessage } = require("../controllers/chatController");
router.use(protect);
router.get("/conversations", getConversations);
router.get("/:requestId/messages", getMessages);
router.post("/:requestId/messages", sendMessage);
module.exports = router;
