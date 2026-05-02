const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    email: {
      type: String,
      default: null,
    },

    name: {
      type: String,
      default: null,
    },

    passwordHash: {
      type: String,
      default: null,
    },

    phone: {
      type: String,
      default: null,
    },

    role: {
      type: String,
      enum: ["ADMIN", "LEARNER"],
      required: true,
    },

    defaultContentTypes: {
      type: [String],
      enum: ["video", "article", "hands_on", "conceptual", "theoretical", "visual"],
      default: [],
    },

    /* ---------- LEARNER PROFILE SIGNALS ---------- */
    clarityTopics: {
      type: [String],
      default: [],
    },

    confusionTopics: {
      type: [String],
      default: [],
    },

    confusionLevel: {
      type: Number,
      default: 0,
    },

    lastAppOpenAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: {
      createdAt: "createdAt",
      updatedAt: true,
    },
  }
);


module.exports = mongoose.model("User", userSchema);
