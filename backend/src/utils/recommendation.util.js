// utils/recommendation.util.js
const predictProbability = require("./mlModel.util").predictProbability;

const calculateDiversityLevel = (userStats) => {

  const {
    overallSuccessRate = 0,
    recentFailures = 0,
    totalAttempts = 0
  } = userStats || {};

  // Cold start → balanced exploration
  if (totalAttempts < 5) {
    return "HIGH";
  }

  // Struggling learner → strong exploration
  if (recentFailures >= 2) {
    return "VERY_HIGH";
  }

  if (overallSuccessRate < 0.4) {
    return "HIGH";
  }

  if (overallSuccessRate >= 0.4 && overallSuccessRate <= 0.7) {
    return "MEDIUM";
  }

  // Performing well → exploit best type
  if (overallSuccessRate > 0.7) {
    return "LOW";
  }

  return "MEDIUM";
};

const applyPersonalization = ({
  videos,
  aiCategory,
  userPreferredCategory,
  userStats,
  // globalStats is optional metadata about overall platform usage
  globalStats = {},
  enableML = true,
  complexityScore,
  maxResults = 6,
}) => {

  if (!videos || videos.length === 0) return [];

  // 1️⃣ Apply boosts
  const boosted = applyBoosts(
    videos,
    aiCategory,
    userPreferredCategory,
    userStats,
    globalStats,
    complexityScore,
    enableML
  );

  // 2️⃣ Re-sort
  boosted.sort((a, b) => b.rankingScore - a.rankingScore);

  
  // 3️⃣ Determine diversity level
  const diversityLevel = calculateDiversityLevel(userStats);

  // 4️⃣ Apply dynamic diversity
  const finalSelection = applyDynamicDiversity(
    boosted,
    diversityLevel,
    maxResults
  );

  return finalSelection;
};

const getComplexityBoost = (contentType, complexity) => {
  if (complexity < 0.4) {
    if (contentType === "hands_on") return 0.08;
    if (contentType === "article") return -0.02;
  }

  if (complexity > 0.7) {
    if (contentType === "article") return 0.08;
    if (contentType === "hands_on") return -0.03;
  }

  if (complexity >= 0.4 && complexity <= 0.7) {
    if (contentType === "video") return 0.03;
  }

  return 0;
};


const applyBoosts = (
  videos,
  aiCategory,
  userCategory,
  userStats,
  globalStats,
  complexityScore,
  enableML = true
) => {

  const MIN_USER_INTERACTIONS = 20;
  const MIN_COLD_START_ATTEMPTS = 5;
  const MIN_GLOBAL_INTERACTIONS = 200;

  const STRONG_THRESHOLD = 0.85;
  const MEDIUM_THRESHOLD = 0.75;
  const MIN_THRESHOLD = 0.60;

  const totalAttempts = userStats?.totalAttempts || 0;

  const isColdStart = totalAttempts < MIN_COLD_START_ATTEMPTS;

  console.log(enableML);
  const useML =
  enableML &&
  totalAttempts >= MIN_USER_INTERACTIONS;

  const clamp = (val, min, max) =>
    Math.max(min, Math.min(max, val));

  return videos
    .map(video => {

      let score = video.rankingScore; // BaseEng
      let boost = 0;

      /* =========================================
         1️⃣ RULE-BASED LAYER (Always Active)
      ==========================================*/

      // AI boost (context-aware)
      if (video.contentType === aiCategory) {
        boost += 0.05;
      }

      // Complexity boost (always allowed)
      boost += getComplexityBoost(
        video.contentType,
        complexityScore
      );

      /* =========================================
         2️⃣ USER PERSONALIZATION (Gated)
      ==========================================*/

      if (!isColdStart) {

        // Preference boost (after user has real behavior)
        if (video.contentType === userCategory) {
          boost += 0.05;
        }

        const successRate =
          userStats?.categorySuccessRates?.[video.contentType];

        if (successRate !== undefined && totalAttempts >= 3) {

          if (successRate > 0.7) {
            boost += 0.05;
          }

          else if (successRate < 0.4) {
            boost -= 0.03;
          }
        }
      }

      /* =========================================
         3️⃣ ML REFINEMENT LAYER
      ==========================================*/

      if (useML) {

        const rawProbability = predictProbability({
          masteryScore: userStats.masteryScore,
          diversityScore: userStats.diversityScore,
          overallSuccessRate: userStats.overallSuccessRate,
          totalAttempts: userStats.totalAttempts,
          durationSeconds: userStats.avgTimeSpent,
          contentType: video.contentType,
        });

        console.log("ML Probability:", rawProbability);

        // Clamp probability to safe bounds
        const probability = clamp(rawProbability, 0.1, 0.9);

        // Limit ML influence
        const mlBoost = Math.min(probability * 0.1, 0.08);

        boost += mlBoost;
      }

      /* =========================================
         FINAL SCORE
      ==========================================*/

      score += boost;

      /* =========================================
         RECOMMENDATION LEVEL
      ==========================================*/

      let recommendationLevel = "normal";

      if (score >= STRONG_THRESHOLD) {
        recommendationLevel = "strong";
      }
      else if (score >= MEDIUM_THRESHOLD) {
        recommendationLevel = "recommended";
      }


      console.log({
        base: video.rankingScore,
        boost,
        finalScore: score,
        modelUsed: useML ? "ML" : "RULE"
      });

      return {
        ...video,
        rankingScore: score,
        recommendationLevel,
        modelUsed: useML ? "ML" : "RULE"
      };
    })
    .filter(video => video.rankingScore >= MIN_THRESHOLD);
};
const applyDynamicDiversity = (videos, level, maxResults) => {

  if (!videos?.length) return [];

  // 🔥 Always sort globally first
  const sortedVideos = [...videos].sort(
    (a, b) => b.rankingScore - a.rankingScore
  );

  const grouped = groupByCategory(sortedVideos);
  const categories = Object.keys(grouped);

  if (!categories.length) return [];

  const result = [];

  // 🔥 Determine strongest by average rankingScore
  const strongest = getStrongestCategoryByScore(grouped);

  const pickFromCategory = (category) => {
    if (grouped[category]?.length) {
      result.push(grouped[category].shift());
    }
  };

  const hasRemaining = () =>
    Object.values(grouped).some(arr => arr.length > 0);

  /* =========================================
     VERY_HIGH → Strict round robin
  ==========================================*/
  if (level === "VERY_HIGH") {

    while (result.length < maxResults && hasRemaining()) {
      for (const category of categories) {
        pickFromCategory(category);
        if (result.length >= maxResults) break;
      }
    }
  }

  /* =========================================
     HIGH → Slightly favor strongest
  ==========================================*/
  else if (level === "HIGH") {

    while (result.length < maxResults && hasRemaining()) {

      pickFromCategory(strongest);

      for (const category of categories) {
        if (category !== strongest) {
          pickFromCategory(category);
        }
        if (result.length >= maxResults) break;
      }
    }
  }

  /* =========================================
     MEDIUM → Moderate dominance
  ==========================================*/
  else if (level === "MEDIUM") {

    while (result.length < maxResults && hasRemaining()) {

      pickFromCategory(strongest);
      pickFromCategory(strongest);

      for (const category of categories) {
        if (category !== strongest) {
          pickFromCategory(category);
        }
        if (result.length >= maxResults) break;
      }
    }
  }

  /* =========================================
     LOW → Exploitation mode
  ==========================================*/
  else if (level === "LOW") {

    while (result.length < maxResults && hasRemaining()) {

      // Heavily bias strongest
      pickFromCategory(strongest);
      pickFromCategory(strongest);
      pickFromCategory(strongest);

      for (const category of categories) {
        if (category !== strongest) {
          pickFromCategory(category);
        }
        if (result.length >= maxResults) break;
      }
    }
  }

  return result.slice(0, maxResults);
};


/* ---------- GROUPING ---------- */
const groupByCategory = (videos) => {
  const map = {};
  for (const video of videos) {
    if (!map[video.contentType]) {
      map[video.contentType] = [];
    }
    map[video.contentType].push(video);
  }
  return map;
};


/* ---------- STRONGEST BY SCORE ---------- */
const getStrongestCategoryByScore = (grouped) => {

  let strongest = null;
  let bestScore = -Infinity;

  for (const category of Object.keys(grouped)) {

    const avgScore =
      grouped[category].reduce((sum, v) => sum + v.rankingScore, 0)
      / grouped[category].length;

    if (avgScore > bestScore) {
      bestScore = avgScore;
      strongest = category;
    }
  }

  return strongest;
};
module.exports = {
  applyPersonalization,
}
