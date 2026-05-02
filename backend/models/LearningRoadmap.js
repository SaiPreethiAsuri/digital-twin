const mongoose = require("mongoose");

const learningRoadmapSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    goal: {
      type: String,
      required: true,
    },
    roadmap: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    progress: {
      type: Number,
      default: 0,
    },
    completedTopics: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

learningRoadmapSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("LearningRoadmap", learningRoadmapSchema);
