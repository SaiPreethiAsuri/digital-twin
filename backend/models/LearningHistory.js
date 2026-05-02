const mongoose = require("mongoose");

const learningHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    videoId: {
      type: String,
      required: true,
      index: true,
    },
    topic: {
      type: String,
      required: true,
      index: true,
    },
    watchDuration: {
      type: Number,
      default: 0,
    },
    rewatchCount: {
      type: Number,
      default: 0,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    watchedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

learningHistorySchema.index({ userId: 1, topic: 1, watchedAt: -1 });

module.exports = mongoose.model("LearningHistory", learningHistorySchema);
