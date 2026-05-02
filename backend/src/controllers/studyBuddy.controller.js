const Roadmap = require("../../models/Roadmap");
const RoadmapStep = require("../../models/RoadmapStep");
const Topic = require("../../models/Topic");
const UserTopicProgress = require("../../models/UserTopicProgress");
const { processTopicResult } = require("../services/learningEngine.service");
const { generateScenarioQuestion, evaluateResponse, chatWithBuddy } = require("../services/aiStudyBuddy.service");
const { getUserStats } = require("../utils/userStats.util");
const Content = require("../../models/Content");

const startSession = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, contentType } = req.body;
    if (!userId || !roadmapId || !topicId) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const [roadmap, topic, progress] = await Promise.all([
      Roadmap.findOne({ roadmapId }),
      Topic.findOne({ topicId }),
      UserTopicProgress.findOne({ userId, roadmapId, topicId })
    ]);

    if (!roadmap || !topic) {
        return res.status(404).json({ error: "Roadmap or topic not found" });
    }

    let videoId = null;
    if (progress?.effectiveContentId) {
        const activeContent = await Content.findOne({ contentId: progress.effectiveContentId });
        if (activeContent) {
            videoId = activeContent.videoId || activeContent.id;
        }
    }

    const userStats = await getUserStats(userId, roadmapId);
    const masteryLevel = userStats.masteryScore || 0.5;
    const confusionLevel = userStats.confusionLevel || 0.5;

    const scenario = await generateScenarioQuestion(
        topic.topicTitle, 
        roadmap.title, 
        contentType || "video", 
        videoId, 
        masteryLevel, 
        confusionLevel
    );
    
    return res.status(200).json({
      question: scenario.question,
      context: scenario.context,
      topicTitle: topic.topicTitle
    });
  } catch (error) {
    console.error("Start study session failed:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

const sendResponse = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, question, userResponse } = req.body;
    
    if (!topicId || !question || !userResponse) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const [topic, progress, roadmap] = await Promise.all([
      Topic.findOne({ topicId }),
      UserTopicProgress.findOne({ userId, roadmapId, topicId }),
      Roadmap.findOne({ roadmapId })
    ]);

    let activeStepId = progress?.stepId;

    if (!activeStepId && roadmap) {
        const step = await RoadmapStep.findOne({ stepId: { $in: roadmap.stepIds }, topicIds: topicId });
        if (step) activeStepId = step.stepId;
    }

    if (!activeStepId) {
      return res.status(404).json({ error: "Could not locate topic within roadmap" });
    }

    const evaluation = await evaluateResponse(topic?.topicTitle || topicId, question, userResponse);

    // Trigger Weighted Reward Engine via processTopicResult
    // We create a temporary interaction context
    const UserContentInteraction = require("../../models/UserContentInteraction");
    const interactionId = `buddy_${Date.now()}`;
    const result = evaluation.score >= 0.7 ? "PASSED" : "FAILED";

    await UserContentInteraction.create({
      interactionId,
      userId,
      roadmapId,
      stepId: activeStepId,
      topicId,
      contentId: "study_buddy_session", 
      contentType: "hands_on", // Buddies are essentially hands-on/conceptual
      result,
      durationSeconds: 120 // Approximation
    });

    const engineResult = await processTopicResult({
      userId,
      roadmapId,
      stepId: activeStepId,
      topicId,
      interactionId,
      result
    });

    return res.status(200).json({
      ...evaluation,
      engineResults: engineResult
    });
  } catch (error) {
    console.error("Send response failed:", error);
    return res.status(500).json({ error: "Internal error" });
  }
};

const chat = async (req, res) => {
  try {
    const { userId, roadmapId, topicId, question, userMessage } = req.body;
    
    if (!topicId || !userMessage) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const topic = await Topic.findOne({ topicId });
    const response = await chatWithBuddy(topic?.topicTitle || topicId, question, userMessage);

    return res.status(200).json({ message: response });
  } catch (error) {
    console.error("Buddy chat failed:", error);
    return res.status(500).json({ error: "Internal error" });
  }
};

module.exports = {
  startSession,
  sendResponse,
  chat
};
