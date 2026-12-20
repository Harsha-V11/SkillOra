
const mongoose = require("mongoose");

// Files are stored outside MongoDB.
// This schema stores only their metadata and storage reference.
const attachmentSchema = new mongoose.Schema(
  {
    storageKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    size: {
      type: Number,
      required: true,
      min: 1,
    },
    durationSeconds: {
      type: Number,
      min: 0,
      default: null,
    },
  },
  { _id: true }
);

// One reaction per user per message.
// A user can change their reaction later.
const reactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    emoji: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
  },
  { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Supports text, image, document, and voice messages.
    messageType: {
      type: String,
      enum: ["text", "image", "file", "voice"],
      default: "text",
      required: true,
    },

    // Supports normal text, links, emojis, and formatted text.
    body: {
      type: String,
      trim: true,
      maxlength: 10000,
      default: "",
    },

    attachments: {
      type: [attachmentSchema],
      default: [],
    },

    // Reply to another message.
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatMessage",
      default: null,
    },

    // Original message when this message is forwarded.
    forwardedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatMessage",
      default: null,
    },

    reactions: {
      type: [reactionSchema],
      default: [],
    },

    // Set by the controller when a message is edited.
    editedAt: {
      type: Date,
      default: null,
    },

    // Users who have read this message.
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    // Users who have received this message.
    deliveredTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    // Delete this message only from selected users' views.
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    // When set, the message is deleted for everyone.
    deletedForEveryoneAt: {
      type: Date,
      default: null,
    },

    // Used to prevent duplicate messages after retries.
    clientMessageId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
  },
  { timestamps: true }
);

// A message must contain text or at least one attachment.
chatMessageSchema.pre("validate", function () {
  const hasText = Boolean(this.body && this.body.trim().length > 0);
  const hasAttachments = this.attachments && this.attachments.length > 0;

  if (!hasText && !hasAttachments) {
    this.invalidate(
      "body",
      "A message must contain text or an attachment."
    );
  }

  if (this.messageType === "text" && !hasText) {
    this.invalidate("body", "Text messages cannot be empty.");
  }

  if (
    ["image", "file", "voice"].includes(this.messageType) &&
    !hasAttachments
  ) {
    this.invalidate(
      "attachments",
      "This message type requires an attachment."
    );
  }

  // A user can have only one reaction on a message.
  const reactionUsers = this.reactions.map((reaction) =>
    reaction.user.toString()
  );

  if (new Set(reactionUsers).size !== reactionUsers.length) {
    this.invalidate(
      "reactions",
      "A user can have only one reaction per message."
    );
  }
});

// Efficient conversation history retrieval.
chatMessageSchema.index({
  conversation: 1,
  createdAt: -1,
});

// Prevent duplicate messages from the same sender
// when the client retries a failed request.
chatMessageSchema.index(
  {
    conversation: 1,
    sender: 1,
    clientMessageId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      clientMessageId: { $type: "string" },
    },
  }
);

chatMessageSchema.index({
  conversation: 1,
  sender: 1,
  createdAt: -1,
});

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
