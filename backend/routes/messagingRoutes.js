
const router = require("express").Router();
const { protect } = require("../middleware/authMiddleware");

const {
  searchMessages,
  updateConversationPreference,
  forwardMessage,
  startDirectConversation,
  blockUser,
  unblockUser,
  reportMessage,
  sendMessageRequest,
  getReceivedRequests,
  getSentRequests,
  respondToRequest,
  listConversations,
  getMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  reactToMessage,
} = require("../controllers/messagingController");

// Apply authentication to ALL routes
router.use(protect);

router.post("/blocks/:userId", blockUser);
router.delete("/blocks/:userId", unblockUser);
router.post("/reports", reportMessage);

router.get("/requests/received", getReceivedRequests);
router.get("/requests/sent", getSentRequests);
router.post("/requests", sendMessageRequest);
router.patch("/requests/:requestId/respond", respondToRequest);

// Direct conversations
router.post("/conversations/direct/:userId", startDirectConversation);
router.get("/conversations", listConversations);
router.get("/conversations/:conversationId/messages", getMessages);
router.get("/conversations/:conversationId/search", searchMessages);
router.patch(
  "/conversations/:conversationId/preferences",
  updateConversationPreference
);
router.post("/conversations/:conversationId/messages", sendMessage);

router.patch("/messages/:messageId", editMessage);
router.delete("/messages/:messageId", deleteMessage);
router.post("/messages/:messageId/reactions", reactToMessage);
router.post("/messages/:messageId/forward", forwardMessage);

module.exports = router;
