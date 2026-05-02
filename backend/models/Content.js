const mongoose = require("mongoose");

const ContentSchema = new mongoose.Schema({
  contentId: {
    type: String,
    required: true,
    unique: true,
  },

  topicId: {
    type: String,
    required: true,
    index: true,
  },

  roadmapId: {
    type: String,
    required: false,
    index: true,
  },

  contentType: {
    type: String,
    enum: ["visual", "conceptual", "hands_on", "article"],
    required: true,
  },
  contentCategory: {
    type: String,
    enum: ["visual", "conceptual", "hands_on", "article", "documentation"],
    required: true,
  },
  title: { type: String, required: true },
  description: { type: String },
  contentLink: { type: String, required: true },
  hostname: { type: String }, // e.g., 'medium.com' or 'docs.mongodb.com'

  durationSeconds: Number,

  rankingScore: Number,

  metadata: {
    viewCount: Number,
    likeCount: Number,
    commentCount: Number,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
  searchKeyword: {
    type: String,
    index: true,
  },
  isMock: {
    type: Boolean,
    default: false,
  }
});

module.exports = mongoose.model("Content", ContentSchema);
