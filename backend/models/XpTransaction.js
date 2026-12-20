const mongoose = require("mongoose");

const xpTransactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  points: { type: Number, required: true, min: 1, max: 10000 },
  reason: { type: String, required: true, trim: true, maxlength: 160 },
  sourceKey: { type: String, required: true, unique: true, maxlength: 200 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

xpTransactionSchema.index({ user: 1, createdAt: -1 });
module.exports = mongoose.model("XpTransaction", xpTransactionSchema);
