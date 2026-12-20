const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: "Community", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["pending", "approved", "rejected", "cancelled"], default: "pending", required: true },
  respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  respondedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ community: 1, user: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });
schema.index({ community: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model("CommunityMembershipRequest", schema);
