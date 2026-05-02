const mongoose = require("mongoose");

const userSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    userId: {
      type: String,
      required: true,
      index: true,
    },

    sessionStartAt: {
      type: Date,
      required: true,
    },

    sessionEndAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = mongoose.model("UserSession", userSessionSchema);
