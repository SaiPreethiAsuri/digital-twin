const mongoose = require("mongoose");

const roadmapStepSchema = new mongoose.Schema(
  {
    stepId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    stepOrder: {
      type: Number,
      required: true,
    },

    topicIds: {
      type: [String], // list of Topic.topicId
      required: true,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = mongoose.model("RoadmapStep", roadmapStepSchema);
