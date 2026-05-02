const UserRoadmap = require("../../models/UserRoadmap");
const UserTopicProgress = require("../../models/UserTopicProgress");
const LearningEngine = require("../services/learningEngine.service");

const startTopic = async (req, res) => {
  try {
    const { userId, roadmapId, stepId, topicId } = req.body;

    if (!userId || !roadmapId || !stepId || !topicId) {
      return res.status(400).json({
        error: "userId, roadmapId, stepId and topicId are required",
      });
    }

    const enrolled = await UserRoadmap.findOne({ userId, roadmapId });
    if (!enrolled) {
      return res.status(403).json({
        error: "User is not enrolled in this roadmap",
      });
    }

    // Keep the existing light behavior for topic-start state transition.
    const progress = await UserTopicProgress.findOne({
      userId,
      roadmapId,
      stepId,
      topicId,
    });

    if (!progress) {
      return res.status(404).json({
        error: "Topic progress not found",
      });
    }

    if (progress.status === "NOT_STARTED") {
      progress.status = "IN_PROGRESS";
      await progress.save();
    }

    return res.status(200).json({
      topicId,
      status: progress.status,
    });
  } catch (error) {
    console.error("Start topic failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const submitTopicResult = async (req, res) => {
  try {
    const {
      userId,
      roadmapId,
      stepId,
      topicId,
      interactionId,
      result,
      quizScore,
      durationSeconds,
      completionPercent,
      hintsUsed,
      pausesCount
    } = req.body;

    if (
      !userId ||
      !roadmapId ||
      !stepId ||
      !topicId ||
      !interactionId ||
      !result
    ) {
      return res.status(400).json({
        error:
          "userId, roadmapId, stepId, topicId, interactionId and result are required",
      });
    }

    if (!["PASSED", "FAILED"].includes(result)) {
      return res.status(400).json({
        error: "result must be PASSED or FAILED",
      });
    }

    const enrolled = await UserRoadmap.findOne({ userId, roadmapId });
    if (!enrolled) {
      return res.status(403).json({
        error: "User is not enrolled in this roadmap",
      });
    }

    const response = await LearningEngine.processTopicResult({
      userId,
      roadmapId,
      stepId,
      topicId,
      interactionId,
      result,
      quizScore,
      durationSeconds,
      completionPercent,
      hintsUsed,
      pausesCount
    });

    return res.status(200).json({
      topicId: response.topicId,
      status: response.status,
      result: response.result,
      reward: response.reward,
      rewardComponents: response.rewardComponents,
      nextRecommendations: response.nextRecommendations,
    });
  } catch (error) {
    if (error.code && error.status) {
      return res.status(error.status).json({ error: error.message });
    }

    console.error("Submit topic result failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

module.exports = {
  startTopic,
  submitTopicResult,
};
