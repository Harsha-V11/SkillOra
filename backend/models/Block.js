
const mongoose = require("mongoose");

const blockSchema = new mongoose.Schema(
  {
    blocker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    blockedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  },
  { timestamps: true }
);

// A user cannot block themselves.
blockSchema.pre("validate", function () {
  if (
    this.blocker &&
    this.blockedUser &&
    this.blocker.toString() === this.blockedUser.toString()
  ) {
    this.invalidate("blockedUser", "You cannot block yourself.");
  }
});

// Each blocker can block a particular user only once.
blockSchema.index(
  { blocker: 1, blockedUser: 1 },
  { unique: true }
);

// Efficient lookup when checking whether either user blocked the other.
blockSchema.index({ blockedUser: 1, blocker: 1 });

module.exports = mongoose.model("Block", blockSchema);
