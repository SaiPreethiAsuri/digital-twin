const express = require("express");
const router = express.Router();
const SystemConfig = require("../../models/SystemConfig");

// GET the 5 Sliders (B1 to B5)
router.get("/weights", async (req, res) => {
  try {
    let config = await SystemConfig.findOne({ configId: "global_weights" });
    if (!config) {
      config = await SystemConfig.create({ configId: "global_weights" });
    }
    return res.status(200).json(config);
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch weights" });
  }
});

// UPDATE the 5 Sliders (POST/PATCH)
router.post("/weights", async (req, res) => {
  try {
    const { masteryWeight, confusionWeight, strategyWeight, difficultyWeight, loopWeight } = req.body;
    
    // Simple validation: Ensure they sum to ~1.0 if strictly following original math
    // But we can allow some flexibility for research.
    
    const config = await SystemConfig.findOneAndUpdate(
      { configId: "global_weights" },
      { 
        masteryWeight, 
        confusionWeight, 
        strategyWeight, 
        difficultyWeight, 
        loopWeight,
        updatedAt: Date.now() 
      },
      { upsert: true, new: true }
    );
    
    return res.status(200).json({ message: "AI Engine Personality Updated Successfully", config });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update engine weights" });
  }
});

module.exports = router;
