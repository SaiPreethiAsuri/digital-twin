const mongoose = require("mongoose");

const roadmapSchema = new mongoose.Schema(
  {
    roadmapId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
    },

    stepIds: {
      type: [String], 
      required: true,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = mongoose.model("Roadmap", roadmapSchema);
