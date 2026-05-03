const UserContentInteraction = require("../../models/UserContentInteraction");
const User = require("../../models/User");

/**
 * Derives current Learner State from Interaction History and Profile.
 */
const getUserStats = async (userId, roadmapId, session = null) => {

  const [interactions, user] = await Promise.all([
    UserContentInteraction.find({
      userId,
      ...(roadmapId ? { roadmapId } : {}),
      result: { $in: ["PASSED", "FAILED"] }
    })
      .select("contentType result createdAt startedAt durationSeconds quizScore")
      .sort({ createdAt: -1, startedAt: -1 }),
    User.findOne({ userId }).select("clarityTopics confusionTopics confusionLevel").lean()
  ]);

  if (!interactions.length) {
    console.log(`[userStats.util] Debug: No interactions found for ${userId}. Returning 0 defaults.`);
    return {
      totalAttempts: 0,
      overallSuccessRate: 0,
      categorySuccessRates: { visual: 0, conceptual: 0, hands_on: 0, article: 0 },
      recentFailures: 0,
      avgTimeSpent: 0,
      masteryScore: 0,
      diversityScore: 0,
      confusionLevel: user?.confusionLevel || 0,
      confusionTopics: user?.confusionTopics || [],
      clarityTopics: user?.clarityTopics || []
    };
  }

  let totalAttempts = interactions.length;
  let totalPass = 0;
  let totalTimeSpent = 0;
  let recentFailures = 0;

  const categoryMap = {};

  interactions.forEach((interaction, index) => {
    const { contentType, result, durationSeconds } = interaction;
    totalTimeSpent += durationSeconds || 0;

    if (!categoryMap[contentType]) {
      categoryMap[contentType] = { attempts: 0, passes: 0 };
    }
    categoryMap[contentType].attempts++;
    if (result === "PASSED") {
      totalPass++;
      categoryMap[contentType].passes++;
    }
    if (index < 3 && result === "FAILED") {
      recentFailures++;
    }
  });

  const overallSuccessRate = totalPass / totalAttempts;
  console.log(`[userStats.util] Debug: totalPass=${totalPass}, totalAttempts=${totalAttempts}, rate=${overallSuccessRate}`);
  const categorySuccessRates = { visual: 0, conceptual: 0, hands_on: 0, article: 0 };
  
  // Fill with actual data
  for (const style of Object.keys(categoryMap)) {
      const data = categoryMap[style];
      if (data && data.attempts > 0) {
          categorySuccessRates[style] = data.passes / data.attempts;
      }
  }

  const avgTimeSpent = totalTimeSpent / totalAttempts;

  /* ---------- Diversity (Entropy) ---------- */
  let diversityScore = 0;
  Object.keys(categoryMap).forEach(category => {
    const p = categoryMap[category].attempts / totalAttempts;
    diversityScore -= p * Math.log(p);
  });

  // 🏆 TRUE MASTERY: Calculate based on quality, not just quantity
  // Mastery = Average(QuizScore * TimeWeight)
  let masterySum = 0;
  interactions.forEach(interaction => {
      if (interaction.result === "PASSED") {
          let score = interaction.quizScore || 0;
          // Apply skim penalty: dur < 30s reduces contribution to 20%
          const timeWeight = (interaction.durationSeconds || 0) < 30 ? 0.2 : 1.0;
          masterySum += (score * timeWeight);
      }
  });
  
  const masteryScore = totalPass > 0 ? (masterySum / totalPass) : 0;

  // Solve topic titles for clarity/confusion arrays
  const recentTopics = {
      confusion: user?.confusionTopics || [],
      clarity: user?.clarityTopics || []
  };

  const topicTitleMap = await getTopicTitleMap([...recentTopics.confusion, ...recentTopics.clarity]);

  return {
    totalAttempts,
    overallSuccessRate,
    categorySuccessRates,
    recentFailures,
    avgTimeSpent,
    masteryScore,
    diversityScore,
    confusionLevel: user?.confusionLevel || 0,
    recentTopics: {
        confusion: recentTopics.confusion.map(id => topicTitleMap[id] || id),
        clarity: recentTopics.clarity.map(id => topicTitleMap[id] || id)
    }
  };
};

/**
 * Helper to resolve topic IDs to Titles
 */
const getTopicTitleMap = async (topicIds) => {
    if (!topicIds || topicIds.length === 0) return {};
    const Topic = require("../../models/Topic");
    const topicDocs = await Topic.find({ topicId: { $in: topicIds } }).select("topicId topicTitle").lean();
    const map = {};
    topicDocs.forEach(t => { map[t.topicId] = t.topicTitle; });
    return map;
};

module.exports = { getUserStats, getTopicTitleMap };

