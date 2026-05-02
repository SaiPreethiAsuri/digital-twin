const { applyPersonalization } = require("../src/utils/recommendation.util");

const mockVideos = [
  { contentType: "video", rankingScore: 0.65 },
  { contentType: "article", rankingScore: 0.68 },
  { contentType: "hands_on", rankingScore: 0.66 },
];

const mockUserStats = {
  masteryScore: 0.6,
  diversityScore: 0.4,
  overallSuccessRate: 0.6,
  totalAttempts: 25,
  avgTimeSpent: 500,
  categorySuccessRates: {
    video: 0.7,
    article: 0.5,
    hands_on: 0.8,
  }
};

console.log("=== RULE BASED ===");
const ruleResults = applyPersonalization({
  videos: mockVideos,
  aiCategory: "video",
  userPreferredCategory: "hands_on",
  userStats: mockUserStats,
  globalStats: {},       // dummy for testing
  complexityScore: 0.5,
  enableML: false
});
console.log(ruleResults);

console.log("\n=== ML ENABLED ===");
const mlResults = applyPersonalization({
  videos: mockVideos,
  aiCategory: "video",
  userPreferredCategory: "hands_on",
  userStats: mockUserStats,
  globalStats: {},       // dummy for testing
  complexityScore: 0.5,
  enableML: true
});
console.log(mlResults);