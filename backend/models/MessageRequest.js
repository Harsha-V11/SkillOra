
const mongoose = require("mongoose");

const messageRequestSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // The first message sent with the request.
    initialMessage: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 4000,
    },

    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "cancelled"],
      default: "pending",
      required: true,
    },

    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },

    respondedAt: {
      type: Date,
      default: null,
    },

    // Used to enforce a cooldown after rejection.
    nextAllowedRequestAt: {
      type: Date,
      default: null,
    },
    pairKey: {
  type: String,
  required: true,
},
  },
  { timestamps: true }
);

// Prevent a user from sending themselves a request.
messageRequestSchema.pre("validate", function () {
  if (
    this.sender &&
    this.recipient &&
    this.sender.toString() === this.recipient.toString()
  ) {
    this.invalidate("recipient", "You cannot message yourself.");
  }

  // Accepted requests must be linked to a conversation.
  if (this.status === "accepted" && !this.conversation) {
    this.invalidate(
      "conversation",
      "An accepted request must have a conversation."
    );
  }

  // Pending requests must not already have a conversation.
  if (this.status === "pending" && this.conversation) {
    this.invalidate(
      "conversation",
      "A pending request cannot have a conversation."
    );
  }
});

// Efficient retrieval of received and sent requests.
messageRequestSchema.index({
  recipient: 1,
  status: 1,
  createdAt: -1,
});

messageRequestSchema.index({
  sender: 1,
  status: 1,
  createdAt: -1,
});

// Only one pending request per sender-recipient pair.
messageRequestSchema.index(
  { pairKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "pending",
    },
  }
);

module.exports = mongoose.model(
  "MessageRequest",
  messageRequestSchema
);
