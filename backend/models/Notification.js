
const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    type: {
      type: String,
      enum: [
        "new_message",
        "message_request",
        "message_request_accepted",
        "group_message",
        "community_message",
        "community_join_request",
        "community_join_approved",
        "community_join_rejected",
        "mention",
        "moderation_alert",
        "system",
      ],
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    body: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },

    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatMessage",
      default: null,
    },

    community: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Community",
      default: null,
    },

    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },

    readAt: {
      type: Date,
      default: null,
    },

    // Optional expiry for temporary notifications.
    expiresAt: {
      type: Date,
      default: null,
    },

    // Extra structured context for the frontend.
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

// Efficient notification inbox queries.
notificationSchema.index({
  recipient: 1,
  isRead: 1,
  createdAt: -1,
});

// Optional TTL expiry. MongoDB removes documents only
// when expiresAt is a valid date.
notificationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

module.exports = mongoose.model(
  "Notification",
  notificationSchema
);
