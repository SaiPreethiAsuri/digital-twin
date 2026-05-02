const { chatWithStudyBuddy } = require("../services/studyBuddy.service");
const {
  generatePersonalizedRoadmap,
  getUserRoadmaps,
} = require("../services/roadmap.service");

const studyBuddyChat = async (req, res) => {
  try {
    const { userId, question, topicId, userAnswer } = req.body;

    if (!userId) {
      return res.status(400).json({
        error: "userId is required",
      });
    }

    const response = await chatWithStudyBuddy({
      userId,
      question,
      topicId,
      userAnswer,
    });
    return res.status(200).json(response);
  } catch (error) {
    console.error("Study buddy chat failed:", error);
    return res.status(500).json({
      error: "Failed to process study buddy chat",
    });
  }
};

const generateRoadmap = async (req, res) => {
  try {
    const { userId, goal, availableStudyTime } = req.body;

    if (!userId || !goal) {
      return res.status(400).json({
        error: "userId and goal are required",
      });
    }

    const roadmap = await generatePersonalizedRoadmap({
      userId,
      goal,
      availableStudyTime,
    });

    return res.status(201).json(roadmap);
  } catch (error) {
    console.error("AI roadmap generation failed:", error);
    return res.status(500).json({
      error: "Failed to generate AI roadmap",
    });
  }
};

const getRoadmapsByUser = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }

    const roadmaps = await getUserRoadmaps(userId);
    return res.status(200).json({ userId, roadmaps });
  } catch (error) {
    console.error("Fetch AI roadmaps failed:", error);
    return res.status(500).json({
      error: "Failed to fetch AI roadmaps",
    });
  }
};

module.exports = {
  studyBuddyChat,
  generateRoadmap,
  getRoadmapsByUser,
};
