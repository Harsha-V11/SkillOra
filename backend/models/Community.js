
const mongoose = require("mongoose");

const communitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },

    image: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // The community's dedicated public chat conversation.
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      unique: true,
    },

    visibility: {
      type: String,
      enum: ["public"],
      default: "public",
      required: true,
    },

    membershipApproval: {
      type: Boolean,
      default: true,
    },

    maxMembers: {
      type: Number,
      min: 2,
      max: 100000,
      default: 10000,
    },

    rules: {
      type: [String],
      default: [],
      validate: {
        validator: (rules) =>
          rules.length <= 20 &&
          rules.every(
            (rule) =>
              typeof rule === "string" &&
              rule.trim().length > 0 &&
              rule.length <= 300
          ),
        message: "A community can have up to 20 valid rules.",
      },
    },

    status: {
      type: String,
      enum: ["active", "suspended", "archived"],
      default: "active",
      required: true,
    },

    memberCount: {
      type: Number,
      min: 1,
      default: 1,
    },
  },
  { timestamps: true }
);

// Prevent duplicate community names, ignoring case.
communitySchema.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 },
  }
);

communitySchema.index({
  category: 1,
  status: 1,
  createdAt: -1,
});

communitySchema.index({
  status: 1,
  createdAt: -1,
});

module.exports = mongoose.model("Community", communitySchema);
