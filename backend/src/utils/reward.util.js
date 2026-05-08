const SystemConfig = require("../../models/SystemConfig");

/**
 * Weighted Reward Engine (R_t)
 * 5-Factor Formula: R_t = B1*dM + B2*dC + B3*S_t + B4*D_t + B5*L_t
 */

const getActiveWeights = async () => {
  try {
    const config = await SystemConfig.findOne({ configId: "global_weights" });
    if (config) {
      return {
        B1: config.masteryWeight,
        B2: config.confusionWeight,
        B3: config.strategyWeight,
        B4: config.difficultyWeight,
        B5: config.loopWeight
      };
    }
  } catch (err) {
    console.error("Failed to fetch dynamic weights, using defaults.");
  }
  
  // High-performance defaults if DB fails
  return { B1: 0.4, B2: 0.3, B3: 0.15, B4: 0.1, B5: 0.05 };
};

const computeStepReward = async (interaction) => {
  const weights = await getActiveWeights();

  console.log("[RewardEngine] Interaction Debug:", JSON.stringify(interaction, null, 2));

  // 1. Mastery Gain (dM) - Time-Weighted Depth Check
  let dM = interaction.quizScore || 0;
  
  // 🛡️ SKIM PENALTY: If duration is too short, slash mastery contribution
  if (interaction.durationSeconds < 30) {
      dM = dM * 0.2; // Only 20% mastery for a speed-run
      console.log(`[RewardEngine] 🏎️ Skim Penalty Applied: Mastery slashed for duration < 30s`);
  }

  // 2. Confusion Change (dC) 
  let dC = 0;
  if (interaction.quizScore >= 0.8 && interaction.durationSeconds > 15) dC = 1; // Clarity (Lowered to 15s for testing)
  else if (interaction.quizScore < 0.4 || (interaction.durationSeconds < 10 && interaction.quizScore < 0.6)) dC = -1; // Confusion

  // 3. Strategy Effectiveness (S_t) - Personalization Alignment
  let S_t = 0.4; 
  
  const User = require("../../models/User");
  const user = await User.findOne({ userId: interaction.userId }).select("defaultContentTypes").lean();
  
  if (user?.defaultContentTypes?.length > 0) {
      const normalizedCurrent = (interaction.contentType || '').toLowerCase();
      const isPreferred = user.defaultContentTypes.some(pref => pref.toLowerCase() === normalizedCurrent);
      if (isPreferred) {
          S_t = 1.0; 
      }
  } else {
      if (interaction.contentType === 'video' || interaction.contentType === 'visual') S_t = 0.8;
  }

  // 4. Difficulty Alignment (D_t) - Zone of Proximal Development (ZPD) logic
  let D_t = 0.5; 
  
  if (interaction.quizScore >= 0.8) {
      if (interaction.durationSeconds < 45) D_t = 0.3; // Too Easy (Boredom Zone)
      else if (interaction.durationSeconds < 180) D_t = 1.0; // Optimal Challenge
      else D_t = 0.7; // Deep Dive
  } else if (interaction.quizScore >= 0.5) {
      D_t = 0.6; // Engaging
  } else {
      D_t = 0.1; // Too Hard
  }

  // 5. Loop Completion (L_t) - Fix: Use 'result' instead of non-existent 'status'
  const L_t = interaction.result === "PASSED" ? 1 : 0;

  // Calculate Weighted Reward
  const totalReward = 
    (weights.B1 * dM) + 
    (weights.B2 * dC) + 
    (weights.B3 * S_t) + 
    (weights.B4 * D_t) + 
    (weights.B5 * L_t);

  return {
    reward: totalReward,
    components: {
      masteryContribution: weights.B1 * dM,
      confusionContribution: weights.B2 * dC,
      strategyContribution: weights.B3 * S_t,
      difficultyContribution: weights.B4 * D_t,
      loopContribution: weights.B5 * L_t,
      rawDeltas: { dM, dC, S_t, D_t, L_t },
      activeWeights: weights
    }
  };
};

module.exports = { computeStepReward, getActiveWeights };
