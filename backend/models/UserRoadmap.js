const mongoose = require("mongoose");

const userRoadmapSchema = new mongoose.Schema(
  {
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
  },
  {
    timestamps: false,
  }
);

userRoadmapSchema.index({ userId: 1, roadmapId: 1 }, { unique: true });

module.exports = mongoose.model("UserRoadmap", userRoadmapSchema);