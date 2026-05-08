const User = require("../../models/User");
const UserRoadmap = require("../../models/UserRoadmap");
const UserTopicProgress = require("../../models/UserTopicProgress");
const Roadmap = require("../../models/Roadmap");
const RoadmapStep = require("../../models/RoadmapStep")
const { getUserStats } = require("../utils/userStats.util");

const initializeUser = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        error: "userId is required",
      });
    }

    const user = await User.findOneAndUpdate(
      { userId },
      { lastAppOpenAt: new Date() },
      { new: true }
    );

    if(!user) {
        return res.status(404).json({
            error: "User not found. Please register"
        })
    }

    const userRoadmap = await UserRoadmap.findOne({ userId });

    return res.status(200).json({
      isReturningUser: Boolean(userRoadmap),
      activeRoadmapId: userRoadmap?.roadmapId || null,
    });
  } catch (error) {
    console.error("Initialize user failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const { processTopicResult } = require("../services/learningEngine.service");
const UserContentInteraction = require("../../models/UserContentInteraction");

const updateProgress = async (req, res) => {
  try {
    const { 
      userId, 
      roadmapId, 
      stepId, 
      topicIds, 
      status,
      // Raw events from SPEC:
      durationSeconds = 0,
      pausesCount = 0,
      seeksCount = 0,
      hintsUsed = 0,
      completionPercent = 0,
      quizScore = null,
      retriesCount = 0,
      contentType = "video",
      contentId = "manual_completion"
    } = req.body;

    if (!userId || !roadmapId || !stepId || !topicIds) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const results = [];

    for (const topicId of topicIds) {
      const interactionId = `int_${Date.now()}_${topicId}`;
      const result = (status === 'COMPLETED' || (quizScore !== null && quizScore >= 0.7)) ? 'PASSED' : 'FAILED';

      // 1. Create Interaction record with all raw events
      await UserContentInteraction.create({
        interactionId,
        userId,
        roadmapId,
        stepId,
        topicId,
        contentId,
        contentType,
        durationSeconds,
        pausesCount,
        seeksCount,
        hintsUsed,
        completionPercent,
        quizScore,
        retriesCount,
        result: "IN_PROGRESS" // Let engine finalize it
      });

      // 2. Trigger Full Reward & Adaptation Loop
      const engineResult = await processTopicResult({
        userId,
        roadmapId,
        stepId,
        topicId,
        interactionId,
        result
      });
      
      results.push(engineResult);
    }

    return res.status(200).json({ 
      message: "Progress updated with full adaptation loop", 
      adaptationLogs: results 
    });
  } catch (err) {
    console.error("Update progress loop failed:", err);
    return res.status(500).json({ error: "Internal error during adaptation" });
  }
};

const getProfile = async (req, res) => {
  try {
    const { userId } = req.query;
    const user = await User.findOne({ userId });
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.status(200).json(user);
  } catch (err) {
    return res.status(500).json({ error: "Internal error" });
  }
};

const updatePreference = async (req, res) => {
  try {
    const { userId, defaultContentTypes, name, phone } = req.body;

    if (!userId) {
      return res.status(400).json({
        error: "userId is required",
      });
    }

    const updateFields = {};
    if (defaultContentTypes !== undefined) updateFields.defaultContentTypes = defaultContentTypes;
    if (name !== undefined) updateFields.name = name;
    if (phone !== undefined) updateFields.phone = phone;

    const user = await User.findOneAndUpdate(
      { userId },
      { $set: updateFields },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      message: "Preferences updated successfully",
      defaultContentTypes: user.defaultContentTypes,
    });
  } catch (error) {
    console.error("Update preference failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const resumeUser = async (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId) {
      return res.status(400).json({
        error: "userId is required",
      });
    }

    // 1. Identify the most recent Roadmap based on actual activity
    const lastActivity = await UserContentInteraction.findOne({ userId })
      .sort({ createdAt: -1 })
      .lean();

    let roadmapId = lastActivity?.roadmapId;

    if (!roadmapId) {
        // Fallback to enrollment if no interactions exist
        const userRoadmap = await UserRoadmap.findOne({ userId }).sort({ createdAt: -1 });
        if (!userRoadmap) {
          return res.status(200).json({
            resumeType: "NONE",
            reason: "No active roadmap found",
          });
        }
        roadmapId = userRoadmap.roadmapId;
    }

    const progressDocs = await UserTopicProgress.find({
      userId,
      roadmapId,
    });

    if (!progressDocs.length) {
      return res.status(200).json({
        resumeType: "NONE",
        roadmapId,
        reason: "No learning activity found",
      });
    }

    // 1. Check for explicit IN_PROGRESS status
    const inProgress = progressDocs.find(
      (p) => p.status === "IN_PROGRESS"
    );

    if (inProgress) {
      return res.status(200).json({
        resumeType: "IN_PROGRESS",
        roadmapId,
        stepId: inProgress.stepId,
        topicId: inProgress.topicId,
        reason: "Picking up where you left off",
      });
    }

    // 2. TEMPORAL FALLBACK: Find the absolute last interaction record
    const lastInteraction = await UserContentInteraction.findOne({ userId, roadmapId })
      .sort({ createdAt: -1 })
      .lean();

    if (lastInteraction) {
      return res.status(200).json({
        resumeType: "LAST_SEEN",
        roadmapId,
        stepId: lastInteraction.stepId,
        topicId: lastInteraction.topicId,
        reason: "Returning to your last active session",
      });
    }

    // 3. Check for FAILED topics to retry
    const failed = progressDocs.find(
      (p) =>
        p.lastAttemptResult === "FAILED" &&
        p.status !== "COMPLETED"
    );

    if (failed) {
      return res.status(200).json({
        resumeType: "RETRY",
        roadmapId,
        stepId: failed.stepId,
        topicId: failed.topicId,
        reason: "Let's tackle that challenge again",
      });
    }

    const roadmap = await Roadmap.findOne({ roadmapId });
    const steps = await RoadmapStep.find({
      stepId: { $in: roadmap.stepIds },
    }).sort({ stepOrder: 1 });

    for (const step of steps) {
      for (const topicId of step.topicIds) {
        const topicProgress = progressDocs.find(
          (p) =>
            p.stepId === step.stepId &&
            p.topicId === topicId
        );

        if (topicProgress && topicProgress.status === "NOT_STARTED") {
          return res.status(200).json({
            resumeType: "NEXT",
            roadmapId,
            stepId: step.stepId,
            topicId,
            reason: "Continue your learning journey",
          });
        }
      }
    }

    return res.status(200).json({
      resumeType: "COMPLETED",
      roadmapId,
      reason: "You have completed this roadmap",
    });
  } catch (error) {
    console.error("Resume user failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const getUserAnalytics = async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "userId is required" });

    // 1. Enrollment stats
    const roadmapCount = await UserRoadmap.countDocuments({ userId });
    
    // 2. Mastery stats (Topics Completed)
    const completedTopics = await UserTopicProgress.countDocuments({ userId, status: "COMPLETED" });
    
    // 3. Performance stats (Quiz Avg)
    const interactions = await UserContentInteraction.find({ userId });
    const quizInteractions = interactions.filter(i => i.quizScore !== null);
    const avgQuizScore = quizInteractions.length 
      ? quizInteractions.reduce((acc, i) => acc + i.quizScore, 0) / quizInteractions.length 
      : 0;

    // 4. Learning Time (In minutes)
    const totalDurationSeconds = interactions.reduce((acc, i) => acc + (i.durationSeconds || 0), 0);
    const totalMinutes = Math.round(totalDurationSeconds / 60);

    // Preferred Content Type
    const styleStats = {};
    quizInteractions.forEach(i => {
      const type = i.contentType;
      if (!styleStats[type]) styleStats[type] = { totalScore: 0, count: 0 };
      styleStats[type].totalScore += i.quizScore;
      styleStats[type].count += 1;
    });

    const user = await User.findOne({ userId }).select("confusionTopics clarityTopics defaultContentTypes").lean();
    let preferredContentType = user?.defaultContentTypes?.[0] || "visual"; 

    // 5. Activity Chart Data (last 7 days)
    const activityData = [];
    
    // Helper to get local date components without UTC shifts
    const getLocalDayStr = (date) => {
        const d = new Date(date);
        return d.toLocaleDateString('en-CA'); // Returns YYYY-MM-DD in local time
    };

    const now = new Date();
    
    for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dayKey = getLocalDayStr(d);
        
        const dayInteractions = interactions.filter(int => {
            return getLocalDayStr(int.createdAt) === dayKey;
        });
        
        activityData.push({
            day: d.toLocaleDateString('en-US', { weekday: 'short' }),
            count: dayInteractions.length,
            duration: Math.round(dayInteractions.reduce((acc, int) => acc + (int.durationSeconds || 0), 0) / 60),
            durationHours: Math.round((dayInteractions.reduce((acc, int) => acc + (int.durationSeconds || 0), 0) / 3600) * 10) / 10
        });
    }

    const { getTopicTitleMap } = require("../utils/userStats.util");
    const recentConfusionIds = user?.confusionTopics?.slice(-10) || [];
    const recentClarityIds  = user?.clarityTopics?.slice(-10)  || [];
    const topicTitleMap = await getTopicTitleMap([...recentConfusionIds, ...recentClarityIds]);

    const profile = {
        recentTopics: {
           confusion: recentConfusionIds.map(id => topicTitleMap[id] || id),
           clarity:   recentClarityIds.map(id  => topicTitleMap[id] || id)
        }
    };

    const advancedStats = await getUserStats(userId);
    console.log(`[Analytics] Stats for ${userId}:`, { 
        successRate: advancedStats.overallSuccessRate, 
        mastery: advancedStats.masteryScore 
    });

    const RewardLog = require("../../models/RewardLog");
    const allRewards = await RewardLog.find({ userId }).lean();
    const lastReward = allRewards.length > 0 ? allRewards[allRewards.length - 1] : null;

    // Calculate Cumulative Growth
    const totalMasteryContribution = allRewards.reduce((acc, r) => acc + (r.masteryContribution || 0), 0);
    const totalClarityContribution = allRewards.reduce((acc, r) => acc + (r.confusionContribution || 0), 0);

    const response = {
      summary: {
          roadmapCount,
          completedTopics,
          avgQuizScore: Math.round(avgQuizScore * 100),
          totalMinutes,
          preferredContentType,
          overallSuccessRate: advancedStats.overallSuccessRate,
          masteryScore: advancedStats.masteryScore,
          categorySuccessRates: advancedStats.categorySuccessRates,
          lastReward: lastReward ? {
              reward: lastReward.reward,
              masteryContribution: lastReward.masteryContribution,
              clarityContribution: lastReward.confusionContribution || 0,
              contentType: lastReward.contentType,
              createdAt: lastReward.createdAt,
              // Add Cumulative Stats
              totalMastery: totalMasteryContribution,
              totalClarity: totalClarityContribution
          } : null
      },
      activity: activityData,
      profile
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Analytics fetch failed:", err);
    return res.status(500).json({ error: "Internal error" });
  }
};

const getUserHistory = async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "userId is required" });

    const interactions = await UserContentInteraction.find({ userId })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const Topic = require("../../models/Topic");
    const topicIds = [...new Set(interactions.map(i => i.topicId))];
    const topics = await Topic.find({ topicId: { $in: topicIds } }).lean();
    const topicMap = {};
    topics.forEach(t => topicMap[t.topicId] = t.topicTitle);

    const formatted = interactions.map(i => ({
        id: i.interactionId,
        topicId: i.topicId,
        topicTitle: topicMap[i.topicId] || i.topicId,
        type: i.contentType,
        result: i.result,
        score: i.quizScore,
        date: i.createdAt,
        duration: Math.round((i.durationSeconds || 0) / 60)
    }));

    return res.status(200).json(formatted);
  } catch (err) {
    return res.status(500).json({ error: "Internal error" });
  }
};

const pivotTopicContent = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, targetType } = req.body;

    if (!userId || !topicId || !targetType) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // 1. Find suitable content of the requested type
    const Content = require("../../models/Content");
    const alternative = await Content.findOne({ topicId, contentType: targetType });

    if (!alternative) {
      return res.status(404).json({ 
        error: `No ${targetType} content found for this topic yet. Try another style!` 
      });
    }

    // 2. Update the user's effective content for this topic
    const progress = await UserTopicProgress.findOneAndUpdate(
      { userId, roadmapId, topicId },
      { $set: { effectiveContentId: alternative.contentId } },
      { new: true }
    );

    if (!progress) {
      return res.status(404).json({ error: "Topic progress not found" });
    }

    return res.status(200).json({
      message: `Pivoted to ${targetType} successfully`,
      newContentId: alternative.contentId,
      contentTitle: alternative.title
    });
  } catch (err) {
    console.error("Pivot failed:", err);
    return res.status(500).json({ error: "Internal error during pivot" });
  }
};

module.exports = {
  initializeUser,
  getProfile,
  updatePreference,
  resumeUser,
  updateProgress,
  getUserAnalytics,
  getUserHistory,
  pivotTopicContent
};
