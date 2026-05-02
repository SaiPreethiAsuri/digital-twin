const User = require("../../models/User");
const UserStats = require("../../models/UserStats");
const LearningHistory = require("../../models/LearningHistory");
const UserTopicProgress = require("../../models/UserTopicProgress");

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const groupByTopic = (history) => {
  const map = new Map();

  for (const item of history) {
    const key = item.topic || "unknown";
    if (!map.has(key)) {
      map.set(key, {
        topic: key,
        totalWatchDuration: 0,
        totalRewatchCount: 0,
        completedCount: 0,
        attempts: 0,
        lastWatchedAt: null,
      });
    }

    const row = map.get(key);
    row.totalWatchDuration += item.watchDuration || 0;
    row.totalRewatchCount += item.rewatchCount || 0;
    row.completedCount += item.completed ? 1 : 0;
    row.attempts += 1;

    if (!row.lastWatchedAt || item.watchedAt > row.lastWatchedAt) {
      row.lastWatchedAt = item.watchedAt;
    }
  }

  return Array.from(map.values());
};

const getStudyTimeThisWeek = (history) => {
  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);

  const secs = history
    .filter((h) => new Date(h.watchedAt) >= weekAgo)
    .reduce((sum, h) => sum + (h.watchDuration || 0), 0);

  return round2(secs / 3600);
};

const calculateClarityConfusion = (topicRows) => {
  const scored = topicRows.map((row) => {
    const completionRate = row.attempts ? row.completedCount / row.attempts : 0;
    const avgRewatch = row.attempts ? row.totalRewatchCount / row.attempts : 0;
    const avgDuration = row.attempts ? row.totalWatchDuration / row.attempts : 0;

    const clarityScore =
      completionRate * 0.6 +
      Math.max(0, 1 - avgRewatch / 3) * 0.25 +
      Math.min(1, avgDuration / 900) * 0.15;

    const confusionScore =
      Math.min(1, avgRewatch / 3) * 0.5 +
      Math.max(0, 1 - completionRate) * 0.35 +
      (row.attempts >= 3 ? 0.15 : 0.05);

    return {
      ...row,
      completionRate,
      clarityScore,
      confusionScore,
    };
  });

  const clarityTopics = scored
    .filter((t) => t.clarityScore >= 0.65)
    .sort((a, b) => b.clarityScore - a.clarityScore)
    .map((t) => t.topic)
    .slice(0, 5);

  const confusionTopics = scored
    .filter((t) => t.confusionScore >= 0.45)
    .sort((a, b) => b.confusionScore - a.confusionScore)
    .map((t) => t.topic)
    .slice(0, 5);

  return { clarityTopics, confusionTopics, scoredTopics: scored };
};

const computeProgress = async (userId) => {
  const progressDocs = await UserTopicProgress.find({ userId })
    .select("status")
    .lean();

  const totalTopics = progressDocs.length;
  const topicsCompleted = progressDocs.filter(
    (doc) => doc.status === "COMPLETED"
  ).length;

  return {
    topicsCompleted,
    totalTopics,
    progressRatio: totalTopics ? topicsCompleted / totalTopics : 0,
  };
};

const computeEngagement = (history, fallbackEngagement = 0) => {
  if (!history.length) {
    return round2(fallbackEngagement || 0);
  }

  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);

  const weekHistory = history.filter(
    (h) => new Date(h.watchedAt) >= weekAgo
  );

  const totalStudyTimeSec = weekHistory.reduce(
    (sum, h) => sum + (h.watchDuration || 0),
    0
  );

  const sessionDays = new Set(
    weekHistory.map((h) => new Date(h.watchedAt).toISOString().slice(0, 10))
  ).size;

  const streakScore = Math.min(sessionDays / 7, 1);
  const timeScore = Math.min(totalStudyTimeSec / (7 * 45 * 60), 1);

  return round2(streakScore * 0.4 + timeScore * 0.6);
};

const getLearningAnalytics = async (userId) => {
  const [user, latestStats, history] = await Promise.all([
    User.findOne({ userId }).lean(),
    UserStats.findOne({ userId }).sort({ updatedAt: -1 }).lean(),
    LearningHistory.find({ userId }).sort({ watchedAt: -1 }).lean(),
  ]);

  const topicRows = groupByTopic(history);
  const { clarityTopics, confusionTopics, scoredTopics } =
    calculateClarityConfusion(topicRows);

  const studyTimeThisWeekHours = getStudyTimeThisWeek(history);
  const progress = await computeProgress(userId);

  const completionRate = latestStats?.completionRate
    ? latestStats.completionRate
    : progress.progressRatio;

  const engagementScore = computeEngagement(
    history,
    latestStats?.engagementScore || 0
  );

  const recommendations = [
    ...confusionTopics.map((topic) =>
      `Revisit ${topic} with a slower pace and examples.`
    ),
    ...clarityTopics.slice(0, 2).map((topic) =>
      `Advance to intermediate content in ${topic}.`
    ),
  ].slice(0, 5);

  return {
    userId,
    preferredCategory: user?.defaultContentTypes?.[0] || null,
    learningStyle: user?.learningStyle || "balanced",
    totalStudyTime: latestStats?.totalStudyTime || 0,
    videosWatched: latestStats?.videosWatched || history.length,
    completionRate: round2(completionRate),
    engagementScore,
    clarityTopics,
    confusionTopics,
    studyTimeThisWeek: `${studyTimeThisWeekHours}h`,
    progress: {
      topicsCompleted: progress.topicsCompleted,
      totalTopics: progress.totalTopics,
      ratio: round2(progress.progressRatio),
    },
    recommendations,
    topicSignals: scoredTopics,
  };
};

module.exports = {
  getLearningAnalytics,
};
