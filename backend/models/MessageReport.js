
const mongoose = require("mongoose");

const messageReportSchema = new mongoose.Schema(
  {
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    reportedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    message: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatMessage",
      default: null,
    },

    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },

    reason: {
      type: String,
      enum: [
        "harassment",
        "spam",
        "hate_speech",
        "inappropriate_content",
        "impersonation",
        "scam",
        "other",
      ],
      required: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    status: {
      type: String,
      enum: ["pending", "reviewing", "resolved", "dismissed"],
      default: "pending",
      required: true,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  { timestamps: true }
);

// Prevent users from reporting themselves.
messageReportSchema.pre("validate", function () {
  if (
    this.reporter &&
    this.reportedUser &&
    this.reporter.toString() === this.reportedUser.toString()
  ) {
    this.invalidate(
      "reportedUser",
      "You cannot report yourself."
    );
  }

  // A report must reference at least a message or a conversation.
  if (!this.message && !this.conversation) {
    this.invalidate(
      "message",
      "A report must reference a message or conversation."
    );
  }
});

// Efficient moderation queue.
messageReportSchema.index({
  status: 1,
  createdAt: -1,
});

messageReportSchema.index({
  reportedUser: 1,
  createdAt: -1,
});

messageReportSchema.index({
  reporter: 1,
  createdAt: -1,
});

module.exports = mongoose.model(
  "MessageReport",
  messageReportSchema
);

