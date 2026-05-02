const mongoose = require("mongoose");

const topicSchema = new mongoose.Schema(
  {
    topicId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    topicTitle: {
      type: String,
      required: true,
    },
    complexityScore: {
    type: Number,
    min: 0,
    max: 1,
    default: 0.5,   // medium complexity fallback
  },

    description: {
      type: String,
      default: "",
    },
    aiRecommendedCategory: {
      type: String,
      enum: ["video", "article", "hands_on"],
      default: null,
    },
    aiSearchQuery: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = mongoose.model("Topic", topicSchema);
