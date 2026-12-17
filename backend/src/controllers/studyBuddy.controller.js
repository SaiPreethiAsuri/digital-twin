const Roadmap = require("../../models/Roadmap");
const RoadmapStep = require("../../models/RoadmapStep");
const Topic = require("../../models/Topic");
const UserTopicProgress = require("../../models/UserTopicProgress");
const { processTopicResult } = require("../services/learningEngine.service");
const {
  generateScenarioQuestionWithMeta,
  evaluateResponseWithMeta,
  chatWithBuddyWithMeta,
} = require("../services/aiStudyBuddy.service");
const { resolveStepAndVideoContext } = require("../services/agentTools.service");

const startSession = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, contentType, contentId, videoId } = req.body;
    if (!userId || !roadmapId || !topicId) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const [roadmap, topic] = await Promise.all([
      Roadmap.findOne({ roadmapId }).lean(),
      Topic.findOne({ topicId }).lean(),
    ]);

    if (!roadmap || !topic) {
      return res.status(404).json({ error: "Roadmap or topic not found" });
    }

    const ctx = await resolveStepAndVideoContext({
      userId,
      roadmapId,
      topicId,
      contentId,
      videoId,
    });

    const scenario = await generateScenarioQuestionWithMeta({
      userId,
      roadmapId,
      topicId,
      contentId,
      topicTitle: ctx.topicTitle || topic.topicTitle,
      roadmapTitle: ctx.roadmapTitle || roadmap.title,
      contentType: contentType || "video",
      videoId: ctx.videoId,
      stepOrder: ctx.stepOrder,
      totalSteps: ctx.totalSteps,
      stepLevel: ctx.stepLevel,
      masteryLevel: ctx.masteryLevel,
      confusionLevel: ctx.confusionLevel,
      traceContext: {
        userId,
        sessionId: `sb_${userId}_${roadmapId}_${topicId}`,
      },
    });

    return res.status(200).json({
      question: scenario.question,
      context: scenario.context,
      topicTitle: topic.topicTitle,
      stepOrder: scenario.stepOrder,
      stepLevel: scenario.stepLevel,
      videoId: scenario.videoId,
      transcriptUsed: scenario.transcriptUsed,
      groundedConcepts: scenario.groundedConcepts,
      agentTrace: scenario.meta?.toolTrace || [],
    });
  } catch (error) {
    console.error("Start study session failed:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

const sendResponse = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, question, context, userResponse, contentId, videoId } = req.body;

    if (!topicId || !question || !userResponse) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const [topic, progress, roadmap] = await Promise.all([
      Topic.findOne({ topicId }).lean(),
      UserTopicProgress.findOne({ userId, roadmapId, topicId }).lean(),
      Roadmap.findOne({ roadmapId }).lean(),
    ]);

    let activeStepId = progress?.stepId;

    if (!activeStepId && roadmap) {
      const step = await RoadmapStep.findOne({
        stepId: { $in: roadmap.stepIds },
        topicIds: topicId,
      }).lean();
      if (step) activeStepId = step.stepId;
    }

    if (!activeStepId) {
      return res.status(404).json({ error: "Could not locate topic within roadmap" });
    }

    const ctx = await resolveStepAndVideoContext({
      userId,
      roadmapId,
      topicId,
      contentId,
      videoId,
    });

    const evaluation = await evaluateResponseWithMeta({
      userId,
      roadmapId,
      topicId,
      contentId,
      topicTitle: ctx.topicTitle || topic?.topicTitle || topicId,
      roadmapTitle: ctx.roadmapTitle || roadmap?.title || "",
      question,
      context: context || "",
      userResponse,
      videoId: ctx.videoId,
      stepOrder: ctx.stepOrder,
      totalSteps: ctx.totalSteps,
      stepLevel: ctx.stepLevel,
      masteryLevel: ctx.masteryLevel,
      confusionLevel: ctx.confusionLevel,
      traceContext: {
        userId,
        sessionId: `sb_${userId}_${roadmapId}_${topicId}`,
      },
    });

    const UserContentInteraction = require("../../models/UserContentInteraction");
    const interactionId = `buddy_${Date.now()}`;
    const result = evaluation.score >= 0.7 ? "PASSED" : "FAILED";

    await UserContentInteraction.create({
      interactionId,
      userId,
      roadmapId,
      stepId: activeStepId,
      topicId,
      contentId: contentId || "study_buddy_session",
      contentType: "hands_on",
      result,
      durationSeconds: 120,
    });

    const engineResult = await processTopicResult({
      userId,
      roadmapId,
      stepId: activeStepId,
      topicId,
      interactionId,
      result,
    });

    return res.status(200).json({
      score: evaluation.score,
      feedback: evaluation.feedback,
      status: evaluation.status,
      suggestions: evaluation.suggestions,
      transcriptEvidence: evaluation.transcriptEvidence,
      stepOrder: evaluation.stepOrder,
      stepLevel: evaluation.stepLevel,
      videoId: evaluation.videoId,
      transcriptUsed: evaluation.transcriptUsed,
      agentTrace: evaluation.meta?.toolTrace || [],
      engineResults: engineResult,
    });
  } catch (error) {
    console.error("Send response failed:", error);
    return res.status(500).json({ error: "Internal error" });
  }
};

const chat = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, question, context, userMessage, contentId, videoId } = req.body;

    if (!topicId || !userMessage) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const ctx = await resolveStepAndVideoContext({
      userId,
      roadmapId,
      topicId,
      contentId,
      videoId,
    });

    const result = await chatWithBuddyWithMeta({
      userId,
      roadmapId,
      topicId,
      contentId,
      topicTitle: ctx.topicTitle || topicId,
      roadmapTitle: ctx.roadmapTitle || "",
      question,
      context: context || "",
      userMessage,
      videoId: ctx.videoId,
      stepOrder: ctx.stepOrder,
      totalSteps: ctx.totalSteps,
      stepLevel: ctx.stepLevel,
      masteryLevel: ctx.masteryLevel,
      confusionLevel: ctx.confusionLevel,
      traceContext: {
        userId,
        sessionId: `sb_${userId}_${roadmapId}_${topicId}`,
      },
    });

    return res.status(200).json({
      message: result.message,
      stepOrder: result.stepOrder,
      stepLevel: result.stepLevel,
      videoId: result.videoId,
      transcriptUsed: result.transcriptUsed,
      agentTrace: result.meta?.toolTrace || [],
    });
  } catch (error) {
    console.error("Buddy chat failed:", error);
    return res.status(500).json({ error: "Internal error" });
  }
};

module.exports = {
  startSession,
  sendResponse,
  chat,
};
