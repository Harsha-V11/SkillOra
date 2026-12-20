const XpTransaction = require("../models/XpTransaction");

const awardXp = async ({ userId, points, reason, sourceKey, metadata = {} }) => {
  if (!userId || !Number.isInteger(points) || points <= 0 || !sourceKey) return null;
  try {
    return await XpTransaction.create({ user: userId, points, reason, sourceKey, metadata });
  } catch (error) {
    // Duplicate source keys make event rewards idempotent (safe on retries).
    if (error.code === 11000) return null;
    throw error;
  }
};

module.exports = { awardXp };
