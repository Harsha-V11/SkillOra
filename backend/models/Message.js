const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
  request: { type: mongoose.Schema.Types.ObjectId, ref: "Request", required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 4000 },
  readAt: { type: Date, default: null },
}, { timestamps: true });

messageSchema.index({ request: 1, createdAt: -1 });
module.exports = mongoose.model("Message", messageSchema);
