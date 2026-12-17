const LearningRoadmap = require("../../models/LearningRoadmap");
const { callLLM, isLLMConfigured } = require("./ai.service");
const { getLearningAnalytics } = require("./analytics.service");

const buildRoadmapPrompt = ({ goal, availableStudyTime, analytics }) => `
Student goal:
${goal}

Available study time per week:
${availableStudyTime || "Not specified"}

Learning analytics summary:
Clarity topics: ${analytics.clarityTopics.join(", ") || "none"}
Confusion topics: ${analytics.confusionTopics.join(", ") || "none"}
Engagement score: ${analytics.engagementScore}
Completion rate: ${Math.round((analytics.completionRate || 0) * 100)}%

Instruction:
Generate a practical 4-week roadmap in JSON.
Allocate extra focus for confusion topics.

Return valid JSON only:
{
  "roadmap": [
    {
      "week": 1,
      "focus": "string",
      "topics": ["..."],
      "estimatedHours": 5
    }
  ]
}
`;

const fallbackRoadmap = ({ goal, analytics }) => ({
  roadmap: [
    {
      week: 1,
      focus: "Foundation setup",
      topics: [
        analytics.confusionTopics[0] || "Fundamentals",
        "Core syntax and basics",
      ],
      estimatedHours: 5,
    },
    {
      week: 2,
      focus: "Applied learning",
      topics: [
        analytics.confusionTopics[1] || "Intermediate patterns",
        "Practice tasks",
      ],
      estimatedHours: 6,
    },
    {
      week: 3,
      focus: "Consolidation",
      topics: [
        ...(analytics.clarityTopics.slice(0, 1) || []),
        "Mixed problem solving",
      ],
      estimatedHours: 6,
    },
    {
      week: 4,
      focus: "Project and review",
      topics: [goal, "Final revision"],
      estimatedHours: 7,
    },
  ],
});

const normalizeRoadmap = (output, fallback) => {
  const weeks = Array.isArray(output?.roadmap) ? output.roadmap : [];

  if (!weeks.length) return fallback;

  return {
    roadmap: weeks.slice(0, 6).map((week, idx) => ({
      week: Number(week?.week) || idx + 1,
      focus: String(week?.focus || `Week ${idx + 1}`),
      topics: Array.isArray(week?.topics)
        ? week.topics.map((t) => String(t)).slice(0, 6)
        : [],
      estimatedHours: Number(week?.estimatedHours) || 5,
    })),
  };
};

const generatePersonalizedRoadmap = async ({
  userId,
  goal,
  availableStudyTime,
}) => {
  const analytics = await getLearningAnalytics(userId);
  const fallback = fallbackRoadmap({ goal, analytics });

  let roadmapPayload = fallback;

  if (isLLMConfigured()) {
    try {
      const aiOutput = await callLLM({
        systemPrompt:
          "You are an AI roadmap generator for learners. Return valid JSON only.",
        userPrompt: buildRoadmapPrompt({
          goal,
          availableStudyTime,
          analytics,
        }),
        temperature: 0.3,
        asJson: true,
        traceContext: {
          agentType: "roadmap",
          userId,
          feature: "ai_personalized_roadmap",
        },
      });

      roadmapPayload = normalizeRoadmap(aiOutput, fallback);
    } catch (error) {
      console.error("Roadmap LLM failed, using fallback:", error.message);
    }
  }

  const doc = await LearningRoadmap.create({
    userId,
    goal,
    roadmap: roadmapPayload.roadmap,
    progress: 0,
    completedTopics: [],
  });

  // 🔥 PRE-ENROLLMENT DISCOVERY: Fill the DB with the 3 styles for all topics immediately
  // This ensures instant loading and "ready-on-enrollment" state
  const { generateRecommendations } = require("./learningEngine.service");
  
  console.log(`[Roadmap Service] ⚡ Initializing Triple-Style Discovery for Roadmap: ${doc._id}`);
  
  const allTopics = doc.roadmap.flatMap(week => week.topics);
  
  // Process topics sequentially in the background to respect LLM rate limits (30 RPM)
  (async () => {
    for (const topicTitle of allTopics) {
      try {
        await generateRecommendations({
          userId,
          roadmapId: doc._id.toString(),
          topicId: topicTitle.toLowerCase().replace(/\s+/g, '_'),
          skipSearch: false
        });
      } catch (err) {
        console.warn(`[Roadmap Service] Discovery failed for topic ${topicTitle}:`, err.message);
      }
    }
    console.log(`[Roadmap Service] ✅ Discovery Complete for all topics in Roadmap ${doc._id}`);
  })();

  return {
    roadmapId: doc._id,
    userId,
    goal,
    roadmap: doc.roadmap,
    progress: doc.progress,
    completedTopics: doc.completedTopics,
    createdAt: doc.createdAt,
    analyticsContext: {
      clarityTopics: analytics.clarityTopics,
      confusionTopics: analytics.confusionTopics,
      engagementScore: analytics.engagementScore,
    },
  };
};

const getUserRoadmaps = async (userId) => {
  return LearningRoadmap.find({ userId }).sort({ createdAt: -1 }).lean();
};

module.exports = {
  generatePersonalizedRoadmap,
  getUserRoadmaps,
};
