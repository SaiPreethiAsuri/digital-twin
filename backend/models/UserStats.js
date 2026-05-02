const mongoose = require("mongoose");

const userStatsSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    totalStudyTime: {
      type: Number,
      default: 0,
    },
    videosWatched: {
      type: Number,
      default: 0,
    },
    completionRate: {
      type: Number,
      default: 0,
    },
    engagementScore: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

userStatsSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model("UserStats", userStatsSchema);
