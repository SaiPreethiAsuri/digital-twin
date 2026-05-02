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

  // 1. Mastery Gain (dM)
  const dM = interaction.quizScore || 0;

  // 2. Confusion Change (dC) 
  // Optimized for Prototypes: High contrast feedback
  let dC = 0;
  if (interaction.quizScore >= 0.8 && interaction.durationSeconds > 60) dC = 1; // Clarity
  else if (interaction.quizScore < 0.4 || (interaction.durationSeconds < 30 && interaction.quizScore < 0.6)) dC = -1; // Confusion / Skimming

  // 3. Strategy Effectiveness (S_t) - Personalization Alignment
  let S_t = 0.4; // Default if not preferred
  
  const User = require("../../models/User");
  const user = await User.findOne({ userId: interaction.userId }).select("defaultContentTypes").lean();
  
  if (user?.defaultContentTypes?.length > 0) {
      // Check if current content type matches any of the user's preferred types
      const normalizedCurrent = (interaction.contentType || '').toLowerCase();
      const isPreferred = user.defaultContentTypes.some(pref => pref.toLowerCase() === normalizedCurrent);
      
      if (isPreferred) {
          S_t = 1.0; // High reward for staying on-strategy
          console.log(`[RewardEngine] Strategy Match: ${normalizedCurrent} matches user preference.`);
      }
  } else {
      // Fallback for bootstrap users
      if (interaction.contentType === 'video' || interaction.contentType === 'visual') S_t = 0.8;
  }
  // 4. Difficulty Alignment (D_t) - Zone of Proximal Development (ZPD) logic
  let D_t = 0.5; // Baseline
  
  if (interaction.quizScore >= 0.8) {
      if (interaction.durationSeconds < 45) D_t = 0.3; // Too Easy (Boredom Zone)
      else if (interaction.durationSeconds < 180) D_t = 1.0; // Optimal Challenge (ZPD)
      else D_t = 0.7; // Slightly inefficient but deep
  } else if (interaction.quizScore >= 0.5) {
      D_t = 0.6; // Struggling but engaging
  } else {
      D_t = 0.1; // Too Hard (Frustration Zone)
  }

  // 5. Loop Completion (L_t)
  const L_t = interaction.status === "COMPLETED" ? 1 : 0;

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

