const mongoose = require("mongoose");

const SystemConfigSchema = new mongoose.Schema({
  configId: {
    type: String,
    default: "global_weights",
    unique: true
  },
  
  // The 5-Factor Formula Weights (B1 to B5)
  masteryWeight: { type: Number, default: 0.4 }, // B1
  confusionWeight: { type: Number, default: 0.3 }, // B2
  strategyWeight: { type: Number, default: 0.15 }, // B3
  difficultyWeight: { type: Number, default: 0.1 }, // B4
  loopWeight: { type: Number, default: 0.05 }, // B5

  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("SystemConfig", SystemConfigSchema);
