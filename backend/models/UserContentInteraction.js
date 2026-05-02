const mongoose = require("mongoose");

const userContentInteractionSchema = new mongoose.Schema(
  {
    interactionId: {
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

    roadmapId: {
      type: String,
      required: true,
      index: true,
    },

    stepId: {
      type: String,
      required: true,
      index: true,
    },

    topicId: {
      type: String,
      required: true,
      index: true,
    },

    contentId: {
      type: String,
      required: true,
      index: true,
    },

    contentType: {
      type: String,
      required: true,
      enum: ["video", "article", "hands_on", "conceptual", "visual"],
    },

    rankingScore: {
      type: Number,
      default: null,
    },

    /* ---------- RAW OBSERVED DATA ---------- */
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    endedAt: {
      type: Date,
      default: null,
    },

    durationSeconds: {
      type: Number,
      default: 0,
    },

    // New behavioral metrics
    pausesCount: {
      type: Number,
      default: 0,
    },

    seeksCount: {
      type: Number,
      default: 0,
    },

    hintsUsed: {
      type: Number,
      default: 0,
    },

    completionPercent: {
      type: Number,
      default: 0, // e.g., 90% of video
    },

    quizScore: {
      type: Number,
      default: null, // Scored outcome
    },

    retriesCount: {
      type: Number,
      default: 0,
    },

    /* ---------- OUTCOME ---------- */
    result: {
      type: String,
      enum: ["VIEWED", "PASSED", "FAILED", "IN_PROGRESS"],
      default: "IN_PROGRESS",
    },

    modelUsed: {
      type: String,
      enum: ["RULE", "ML", "UNKNOWN"],
      default: "UNKNOWN",
    },

    wasRecommended: {
      type: Boolean,
      default: false,
    },
    
    difficultyLevel: {
      type: Number,
      default: 0.5, // e.g., 0-1
    }
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "UserContentInteraction",
  userContentInteractionSchema
);
