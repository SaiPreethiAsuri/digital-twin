const UserContentInteraction = require("../../models/UserContentInteraction");

const MIN_TOPIC_ATTEMPTS = 5;

const getTopicContentEffectiveness = async (req, res) => {
  try {
    const { topicId } = req.params;
    if (!topicId) {
      return res.status(400).json({ error: "topicId is required" });
    }

    const stats = await UserContentInteraction.aggregate([
      {
        $match: {
          topicId,
          result: { $in: ["PASSED", "FAILED"] },
          durationSeconds: { $ne: null },
        },
      },
      {
        $group: {
          _id: "$contentType",
          attempts: { $sum: 1 },
          passed: {
            $sum: { $cond: [{ $eq: ["$result", "PASSED"] }, 1, 0] },
          },
          avgDurationSeconds: { $avg: "$durationSeconds" },
        },
      },
      {
        $project: {
          _id: 0,
          contentType: "$_id",
          attempts: 1,
          avgDurationSeconds: { $round: ["$avgDurationSeconds", 0] },
          successRate: {
            $cond: [
              { $eq: ["$attempts", 0] },
              0,
              { $divide: ["$passed", "$attempts"] },
            ],
          },
        },
      },
    ]);

    const sampleSize = stats.reduce((sum, s) => sum + s.attempts, 0);
    const isReliable = sampleSize >= MIN_TOPIC_ATTEMPTS;

    if (!stats.length || !isReliable) {
      return res.status(200).json({
        topicId,
        bestContentType: null,
        confidence: 0,
        sampleSize,
        isReliable: false,
        source: "ANALYTICS",
        stats: [],
        reason: "Insufficient interaction data",
      });
    }

    let best = stats[0];
    for (const s of stats) {
      if (s.successRate > best.successRate) best = s;
    }

    return res.status(200).json({
      topicId,
      bestContentType: best.contentType,
      confidence: Number(best.successRate.toFixed(2)),
      sampleSize,
      isReliable: true,
      source: "ANALYTICS",
      stats,
    });
  } catch (err) {
    console.error("Topic content effectiveness failed:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};

const MIN_USER_ATTEMPTS = 10;

const getUserLearningProfile = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        error: "userId is required",
      });
    }

    const stats = await UserContentInteraction.aggregate([
      {
        $match: {
          userId,
          result: { $in: ["PASSED", "FAILED"] },
          durationSeconds: { $ne: null },
        },
      },
      {
        $group: {
          _id: "$contentType",
          attempts: { $sum: 1 },
          passed: {
            $sum: {
              $cond: [{ $eq: ["$result", "PASSED"] }, 1, 0],
            },
          },
          avgDurationSeconds: { $avg: "$durationSeconds" },
        },
      },
      {
        $project: {
          _id: 0,
          contentType: "$_id",
          attempts: 1,
          avgDurationSeconds: {
            $round: ["$avgDurationSeconds", 0],
          },
          successRate: {
            $cond: [
              { $eq: ["$attempts", 0] },
              0,
              { $divide: ["$passed", "$attempts"] },
            ],
          },
        },
      },
      { $sort: { attempts: -1 } },
    ]);

    const sampleSize = stats.reduce(
      (sum, s) => sum + s.attempts,
      0
    );

    const isReliable = sampleSize >= MIN_USER_ATTEMPTS;

    if (!stats.length || !isReliable) {
      return res.status(200).json({
        userId,
        sampleSize,
        isReliable: false,
        contentPreferences: [],
        reason: "Insufficient interaction data",
      });
    }

    return res.status(200).json({
      userId,
      sampleSize,
      isReliable: true,
      contentPreferences: stats,
    });
  } catch (err) {
    console.error("User learning profile failed:", err);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const getTopicDifficulty = async (req, res) => {
  try {
    const { topicId } = req.params;

    if (!topicId) {
      return res.status(400).json({
        error: "topicId is required",
      });
    }

    const stats = await UserContentInteraction.aggregate([
      {
        $match: {
          topicId,
          result: { $in: ["PASSED", "FAILED"] },
        },
      },
      {
        $group: {
          _id: null,
          attempts: { $sum: 1 },
          passed: {
            $sum: {
              $cond: [{ $eq: ["$result", "PASSED"] }, 1, 0],
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          attempts: 1,
          passRate: {
            $cond: [
              { $eq: ["$attempts", 0] },
              0,
              { $divide: ["$passed", "$attempts"] },
            ],
          },
        },
      },
    ]);

    if (!stats.length || stats[0].attempts < MIN_TOPIC_ATTEMPTS) {
      return res.status(200).json({
        topicId,
        attempts: stats[0]?.attempts || 0,
        passRate: Number((stats[0]?.passRate || 0).toFixed(2)),
        difficulty: "UNKNOWN",
        isReliable: false,
        reason: "Insufficient interaction data",
      });
    }

    const { attempts, passRate } = stats[0];

    let difficulty = "MEDIUM";
    if (passRate >= 0.75) difficulty = "EASY";
    else if (passRate < 0.5) difficulty = "HARD";

    return res.status(200).json({
      topicId,
      attempts,
      passRate: Number(passRate.toFixed(2)),
      difficulty,
      isReliable: true,
    });
  } catch (err) {
    console.error("Topic difficulty failed:", err);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const MIN_GLOBAL_ATTEMPTS = 30;


const getGlobalContentEffectiveness = async (req, res) => {
  try {
    const stats = await UserContentInteraction.aggregate([
      {
        $match: {
          result: { $in: ["PASSED", "FAILED"] },
          durationSeconds: { $ne: null },
        },
      },
      {
        $group: {
          _id: "$contentType",
          attempts: { $sum: 1 },
          passed: {
            $sum: {
              $cond: [{ $eq: ["$result", "PASSED"] }, 1, 0],
            },
          },
          avgDurationSeconds: { $avg: "$durationSeconds" },
        },
      },
      {
        $project: {
          _id: 0,
          contentType: "$_id",
          attempts: 1,
          avgDurationSeconds: {
            $round: ["$avgDurationSeconds", 0],
          },
          successRate: {
            $cond: [
              { $eq: ["$attempts", 0] },
              0,
              { $divide: ["$passed", "$attempts"] },
            ],
          },
        },
      },
      { $sort: { successRate: -1 } },
    ]);

    const sampleSize = stats.reduce(
      (sum, s) => sum + s.attempts,
      0
    );

    const isReliable = sampleSize >= MIN_GLOBAL_ATTEMPTS;

    if (!stats.length || !isReliable) {
      return res.status(200).json({
        sampleSize,
        isReliable: false,
        contentEffectiveness: [],
        reason: "Insufficient interaction data",
      });
    }

    return res.status(200).json({
      sampleSize,
      isReliable: true,
      contentEffectiveness: stats,
    });
  } catch (err) {
    console.error("Global content effectiveness failed:", err);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};




module.exports = {
  getTopicContentEffectiveness,
  getUserLearningProfile,
  getTopicDifficulty,
  getGlobalContentEffectiveness
};
