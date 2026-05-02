const mongoose = require("mongoose");

const RewardLogSchema = new mongoose.Schema({
  
  /* ---------- IDENTIFIERS ---------- */
  userId: {
    type: String,
    required: true,
    index: true,
  },

  roadmapId: {
    type: String,
    required: true,
  },

  stepId: {
    type: String,
    required: true,
  },

  topicId: {
    type: String,
    required: true,
  },

  /* ---------- ACTION ---------- */
  contentType: {
    type: String,
    required: true,
    enum: ["video", "article", "hands_on", "conceptual", "visual"],
  },

  recentFailures: {
    type: Number,
    required: true,
  },

  rankingScore: {
    type: Number,
    default: null,
  },

  /* ---------- WEIGHTED REWARD COMPONENTS (R_t) ---------- */
  reward: {
    type: Number,
    required: true,
  },

  // ΔM_t: Mastery gain estimate
  masteryContribution: {
    type: Number,
    default: null,
  },

  // ΔC_t: Confusion reduction contribution
  confusionContribution: {
    type: Number,
    default: null,
  },

  // S_t: Strategy effectiveness (content-type alignment)
  strategyContribution: {
    type: Number,
    default: null,
  },

  // D_t: Difficulty alignment (ZPD)
  alignmentContribution: {
    type: Number,
    default: null,
  },

  // L_t: Loop completion/success signal
  completionContribution: {
    type: Number,
    default: null,
  },

  modelUsed: {
    type: String,
    required: true,
    enum: ["RULE", "ML", "UNKNOWN"],
  },

  /* ---------- LEARNER STATE SNAPSHOT ---------- */
  masteryScore: {
    type: Number,
    required: true,
  },

  confusionLevel: {
    type: Number,
    default: 0,
  },

  overallSuccessRate: {
    type: Number,
    required: true,
  },

  totalAttempts: {
    type: Number,
    required: true,
  },

  /* ---------- OBSERVED DATA ---------- */
  durationSeconds: {
    type: Number,
    required: true,
  },

  result: {
    type: String,
    enum: ["PASSED", "FAILED"],
    required: true,
  },

  activeWeights: {
    B1: { type: Number, default: 0.4 },
    B2: { type: Number, default: 0.3 },
    B3: { type: Number, default: 0.15 },
    B4: { type: Number, default: 0.1 },
    B5: { type: Number, default: 0.05 },
  },
  
  rawDeltas: {
    dM: Number,
    dC: Number,
    S_t: Number,
    D_t: Number,
    L_t: Number
  },

}, { timestamps: true });


module.exports = mongoose.model("RewardLog", RewardLogSchema);
