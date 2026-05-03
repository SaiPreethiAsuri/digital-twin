const express = require("express");
const router = express.Router();
const RewardLog = require("../../models/RewardLog");
const User = require("../../models/User");

/**
 * GET /api/vitals/:userId
 * Returns the most recent reward logs and the current learner profile state.
 */
router.get("/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const UserTopicProgress = require("../../models/UserTopicProgress");
    const { getUserStats } = require("../utils/userStats.util");

    // 🎯 Detect target topic (Either from request query or latest interaction)
    const targetTopicId = (req.query.topicId && req.query.topicId !== "undefined" && req.query.topicId !== "null") ? req.query.topicId : null;
    let latestProgress;
    
    if (targetTopicId) {
        latestProgress = await UserTopicProgress.findOne({ userId, topicId: targetTopicId }).sort({ updatedAt: -1 }).lean();
    } else {
        latestProgress = await UserTopicProgress.findOne({ userId }).sort({ updatedAt: -1 }).lean();
    }

    // 🎯 Detect target roadmap (Prioritize active topic, fallback to latest activity)
    let roadmapId = latestProgress?.roadmapId;
    if (!roadmapId) {
        const latestLog = await RewardLog.findOne({ userId }).sort({ createdAt: -1 }).select("roadmapId").lean();
        roadmapId = latestLog?.roadmapId || "bootstrap_roadmap";
    }

    // 🏆 RESILIENT FETCH: Try topic-specific logs first, fallback to user's global recent logs
    let logs = [];
    if (targetTopicId) {
        logs = await RewardLog.find({ userId, topicId: targetTopicId }).sort({ createdAt: -1 }).limit(10).lean();
    }
    
    if (logs.length === 0) {
        logs = await RewardLog.find({ userId }).sort({ createdAt: -1 }).limit(10).lean();
    }

    const [user, stats] = await Promise.all([
      User.findOne({ userId }).select("confusionLevel confusionTopics clarityTopics").lean(),
      getUserStats(userId, roadmapId)
    ]);

    const { getTopicTitleMap } = require("../utils/userStats.util");
    const confusionIds = user?.confusionTopics?.slice(-5) || [];
    const clarityIds = user?.clarityTopics?.slice(-5) || [];
    const titleMap = await getTopicTitleMap([...confusionIds, ...clarityIds]);

    // 🔥 Detect Strategic Pivot for the active topic
    const activeTopicId = latestProgress?.topicId;
    const isPivotActive = latestProgress?.lastAttemptResult === "FAILED" || latestProgress?.lastAttemptResult === "STRENGTHENING";
    const pivotReason = latestProgress?.adaptiveStrategyReason || (isPivotActive ? "Switching learning style to resolve confusion" : null);

    res.json({
      latestLogs: logs,
      isPivotActive,
      pivotReason,
      recommendations: latestProgress?.activeRecommendations || [],
      topicProgress: latestProgress ? {
          status: latestProgress.status,
          lastAttemptResult: latestProgress.lastAttemptResult,
          adaptiveStrategyReason: latestProgress.adaptiveStrategyReason
      } : null,

      profile: {
        confusionLevel: Math.max(user?.confusionLevel ?? 0, 0),
        confusionCount: user?.confusionTopics?.length || 0,
        clarityCount: user?.clarityTopics?.length || 0,
        recentTopics: {
          confusion: confusionIds.map(id => titleMap[id] || id),
          clarity: clarityIds.map(id => titleMap[id] || id)
        },
        stats: {
          masteryScore: stats.masteryScore,
          overallSuccessRate: stats.overallSuccessRate,
          categorySuccessRates: stats.categorySuccessRates,
          totalAttempts: stats.totalAttempts,
          recentFailures: stats.recentFailures
        }
      }
    });

  } catch (err) {
    console.error("Vitals fetch failed:", err);
    res.status(500).json({ error: "Focus telemetry interrupted" });
  }
});

/**
 * POST /api/vitals/simulate
 */
router.post("/simulate", async (req, res) => {
  try {
    const { userId, type, roadmapId: reqRoadmapId, stepId: reqStepId, topicId: reqTopicId } = req.body;
    const { processTopicResult } = require("../services/learningEngine.service");
    const UserContentInteraction = require("../../models/UserContentInteraction");
    const UserTopicProgress = require("../../models/UserTopicProgress");

    // 🎯 Use provided IDs if available, otherwise find active context
    let targetRoadmapId = req.body.roadmapId;
    let targetStepId = req.body.stepId;
    let targetTopicId = req.body.topicId;

    if (!targetRoadmapId || !targetStepId || !targetTopicId) {
        const activeProgress = await UserTopicProgress.findOne({ 
            userId, 
            status: { $in: ["IN_PROGRESS", "NOT_STARTED"] } 
        }).sort({ updatedAt: -1 }).lean();

        targetRoadmapId = targetRoadmapId || activeProgress?.roadmapId || "bootstrap_roadmap";
        targetStepId = targetStepId || activeProgress?.stepId || "bootstrap_step";
        targetTopicId = targetTopicId || activeProgress?.topicId || "bootstrap_topic";
    }

    const roadmapId = targetRoadmapId;
    const stepId = targetStepId;
    const topicId = targetTopicId;

    const scenarios = {
      SUCCESS: { result: "PASSED", score: 1.0, duration: 120 },
      FAILURE: { result: "FAILED", score: 0.3, duration: 200 },
      SKIM: { result: "PASSED", score: 0.9, duration: 15 }
    };


    const s = scenarios[type] || scenarios.SUCCESS;
    const interactionId = `sim_ui_${Date.now()}`;

    // 0. Ensure Progress exists
    const progress = await UserTopicProgress.findOneAndUpdate(
      { userId, roadmapId, stepId, topicId },
      { 
        $setOnInsert: { status: "IN_PROGRESS", lastAttemptResult: "NONE" } 
      },
      { upsert: true, new: true }
    );

    const Content = require("../../models/Content");
    const User = require("../../models/User");
    
    let realContent = null;
    if (progress && progress.effectiveContentId) {
        realContent = await Content.findOne({ contentId: progress.effectiveContentId }).lean();
    }
    
    if (!realContent) {
        // 🎯 INTELLIGENT SIMULATION: Match the requested style, or fallback to user preference
        const requestedStyle = req.body.contentType;
        const user = await User.findOne({ userId }).select("defaultContentTypes").lean();
        const preferredStyle = requestedStyle || user?.defaultContentTypes?.[0] || "visual";
        
        // Use requested style directly for analytics accuracy if real content is missing
        if (requestedStyle) {
            console.log(`[Simulation] 🎯 Style Override: Forcing ${requestedStyle} for analytics.`);
        }

        realContent = await Content.findOne({ 
            topicId, 
            $or: [
                { contentType: preferredStyle },
                { contentCategory: preferredStyle },
                { contentType: preferredStyle === 'hands_on' ? 'hands-on' : preferredStyle }
            ]
        }).lean();

        // Final fallback: just take anything if preference search fails
        if (!realContent) {
            realContent = await Content.findOne({ topicId }).lean();
        }
    }
    // 🏆 ANALYTICS OVERRIDE: Ensure interaction style matches user's simulation intent
    const interactionStyle = req.body.contentType || (realContent?.contentType === 'video' || realContent?.contentCategory === 'visual' ? 'visual' : 
                             (realContent?.contentType === 'article' ? 'article' : 
                             (realContent?.contentType === 'hands-on' || realContent?.contentType === 'hands_on') ? 'hands_on' : 
                             (realContent?.contentType || "visual")));

    // 1. Create interaction in DB
    console.log(`[Simulation] 💾 Creating record for Interaction: ${interactionId} | Topic: ${topicId}`);
    const interactionDoc = await UserContentInteraction.create({
      interactionId,
      userId,
      roadmapId,
      stepId,
      topicId,
      contentId: realContent?.contentId || "bootstrap_content",
      contentType: interactionStyle,
      contentLink: realContent?.contentLink || "https://www.youtube.com/watch?v=ad79nYk2kEg",
      startedAt: new Date(Date.now() - s.duration * 1000),
      durationSeconds: s.duration,
      quizScore: s.score,
      result: s.result,
      modelUsed: "ML",
      wasRecommended: true
    });

    if (!interactionDoc) {
        throw new Error("Critical: Failed to persist simulation interaction to database.");
    }



    // 🧪 Give DB a tiny breather to ensure the interaction is fully index-ready
    await new Promise(resolve => setTimeout(resolve, 50));

    const result = await processTopicResult({
      userId,
      roadmapId,
      stepId,
      topicId,
      interactionId,
      result: s.result,
      quizScore: s.score,
      durationSeconds: s.duration,
      weights: req.body.weights ? {
          masteryWeight: req.body.weights.B1,
          confusionWeight: req.body.weights.B2,
          strategyWeight: req.body.weights.B3,
          difficultyWeight: req.body.weights.B4,
          loopWeight: req.body.weights.B5
      } : null // Pass translated sliders from UI
    });


    res.json({ 
      success: true, 
      reward: result.reward,
      context: {
        topicId,
        result: s.result,
        pivot: result.nextRecommendations?.find(r => r.pathLabel === "Refined Strategy")?.reason,
        nextEffectiveId: result.effectiveContentId // 🚀 PIVOT HOOK
      }
    });

  } catch (err) {
    console.error("Simulation failed:", err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
