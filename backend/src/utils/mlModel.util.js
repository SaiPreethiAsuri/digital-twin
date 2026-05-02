// utils/mlModel.util.js

// src/utils/predictProbability.util.js

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

// 🔥 Learned logistic regression weights
const INTERCEPT = -1.234026;

const WEIGHTS = {
  masteryScore: 0.7874,
  diversityScore: 0.1840,
  overallSuccessRate: 0.7874,
  totalAttempts: -0.0018,
  durationSeconds: 0.0009,
  contentType: {
    article: -0.0992,
    hands_on: 0.1075,
    video: -0.0083,
  }
};

const predictProbability = ({
  masteryScore = 0,
  diversityScore = 0,
  overallSuccessRate = 0,
  totalAttempts = 0,
  durationSeconds = 0,
  contentType
}) => {

  const contentWeight =
    WEIGHTS.contentType[contentType] ?? 0;

  const z =
    INTERCEPT +
    WEIGHTS.masteryScore * masteryScore +
    WEIGHTS.diversityScore * diversityScore +
    WEIGHTS.overallSuccessRate * overallSuccessRate +
    WEIGHTS.totalAttempts * totalAttempts +
    WEIGHTS.durationSeconds * durationSeconds +
    contentWeight;

  return sigmoid(z);
};


module.exports = {
  predictProbability
};
