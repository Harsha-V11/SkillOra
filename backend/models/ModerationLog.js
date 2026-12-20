
const mongoose = require("mongoose");

const moderationLogSchema = new mongoose.Schema(
  {
    moderator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    action: {
      type: String,
      enum: [
        "message_deleted",
        "user_warned",
        "user_removed",
        "user_muted",
        "user_banned",
        "member_approved",
        "member_rejected",
        "role_changed",
        "community_updated",
        "community_suspended",
        "report_resolved",
        "report_dismissed",
      ],
      required: true,
    },

    community: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Community",
      default: null,
    },

    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },

    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatMessage",
      default: null,
    },

    report: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MessageReport",
      default: null,
    },

    details: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

// Moderation history for a community.
moderationLogSchema.index({
  community: 1,
  createdAt: -1,
});

// Actions performed by a moderator.
moderationLogSchema.index({
  moderator: 1,
  createdAt: -1,
});

// History relating to a particular user.
moderationLogSchema.index({
  targetUser: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "ModerationLog",
  moderationLogSchema
);
