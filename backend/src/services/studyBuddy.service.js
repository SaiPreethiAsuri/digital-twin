const ChatMessage = require("../../models/ChatMessage");
const Topic = require("../../models/Topic");
const UserTopicProgress = require("../../models/UserTopicProgress");
const { callLLM, isLLMConfigured } = require("./ai.service");
const { getLearningAnalytics } = require("./analytics.service");
const { runStudyBuddySession } = require("./amplitudeAi.service");


const toPercent = (v) => `${Math.round((v || 0) * 100)}%`;

const getScenarioTopic = async (userId, inputTopicId) => {
  if (inputTopicId) {
    const topic = await Topic.findOne({ topicId: inputTopicId })
      .select("topicId topicTitle")
      .lean();
    return {
      topicId: inputTopicId,
      topicTitle: topic?.topicTitle || inputTopicId,
    };
  }

  const latestCompleted = await UserTopicProgress.findOne({
    userId,
    status: "COMPLETED",
  })
    .sort({ updatedAt: -1 })
    .select("topicId")
    .lean();

  if (!latestCompleted?.topicId) {
    return {
      topicId: null,
      topicTitle: "core concepts",
    };
  }

  const topic = await Topic.findOne({ topicId: latestCompleted.topicId })
    .select("topicId topicTitle")
    .lean();

  return {
    topicId: latestCompleted.topicId,
    topicTitle: topic?.topicTitle || latestCompleted.topicId,
  };
};

const buildScenarioPrompt = ({
  analytics,
  topicTitle,
  mode,
  userQuestion,
  userAnswer,
}) => `
You are an AI Study Buddy for adaptive learning.
Return valid JSON only.

Student learning summary:
- Clarity topics: ${analytics.clarityTopics.join(", ") || "none"}
- Confusion topics: ${analytics.confusionTopics.join(", ") || "none"}
- Study time this week: ${analytics.studyTimeThisWeek}
- Completion rate: ${toPercent(analytics.completionRate)}
- Engagement score: ${analytics.engagementScore}
- Progress: ${analytics.progress.topicsCompleted}/${analytics.progress.totalTopics}

Scenario topic to assess: ${topicTitle}
Mode: ${mode}
User question: ${userQuestion || "Generate a scenario test"}
User answer: ${userAnswer || "N/A"}

If mode is question:
- Generate ONE realistic scenario question on the topic.
- Add 3 hints.

If mode is evaluation:
- Evaluate the user answer from 0 to 100.
- verdict: correct | partially_correct | incorrect
- Identify strengths, gaps, misconceptions.
- Provide next recommendation.
- Provide next scenario question.

Output JSON schema:
{
  "mode": "question|evaluation",
  "topic": "",
  "scenario": "",
  "question": "",
  "hints": ["", "", ""],
  "evaluation": {
    "score": 0,
    "verdict": "correct|partially_correct|incorrect",
    "strengths": [],
    "gaps": [],
    "misconceptions": []
  },
  "feedback": "",
  "nextRecommendation": "",
  "nextScenario": "",
  "clarityTopics": [],
  "confusionTopics": [],
  "studyTimeThisWeek": "",
  "completionRate": "",
  "recommendations": []
}
`;

const buildFallbackQuestion = ({ analytics, topicTitle }) => ({
  mode: "question",
  topic: topicTitle,
  scenario: `You are building a small learning app feature involving ${topicTitle}.`,
  question: `How would you approach implementing ${topicTitle} in a practical way, and why?`,
  hints: [
    "Break the problem into inputs, process, and output.",
    "Explain one potential failure case.",
    "Describe how you would verify correctness.",
  ],
  evaluation: {
    score: 0,
    verdict: "partially_correct",
    strengths: [],
    gaps: [],
    misconceptions: [],
  },
  feedback:
    "Take your time and answer step by step. Focus on reasoning and practical tradeoffs.",
  nextRecommendation:
    `Review ${analytics.confusionTopics[0] || topicTitle} before answering deeply.`,
  nextScenario: "",
  clarityTopics: analytics.clarityTopics,
  confusionTopics: analytics.confusionTopics,
  studyTimeThisWeek: analytics.studyTimeThisWeek,
  completionRate: toPercent(analytics.completionRate),
  recommendations: analytics.recommendations,
});

const buildFallbackEvaluation = ({ analytics, topicTitle, userAnswer }) => {
  const answerLen = String(userAnswer || "").trim().length;
  let score = 45;
  let verdict = "incorrect";

  if (answerLen > 80) {
    score = 65;
    verdict = "partially_correct";
  }
  if (answerLen > 180) {
    score = 78;
    verdict = "partially_correct";
  }

  return {
    mode: "evaluation",
    topic: topicTitle,
    scenario: `Assessment for ${topicTitle}`,
    question: "",
    hints: [],
    evaluation: {
      score,
      verdict,
      strengths: [
        "You attempted a structured explanation.",
      ],
      gaps: [
        `Add more concrete examples specific to ${topicTitle}.`,
      ],
      misconceptions: [],
    },
    feedback:
      "Good attempt. Strengthen your explanation with one end-to-end real-world example and edge cases.",
    nextRecommendation: `Practice another scenario on ${
      analytics.confusionTopics[0] || topicTitle
    } and compare approaches.`,
    nextScenario: `In a production system, what tradeoffs would you consider first when applying ${topicTitle}?`,
    clarityTopics: analytics.clarityTopics,
    confusionTopics: analytics.confusionTopics,
    studyTimeThisWeek: analytics.studyTimeThisWeek,
    completionRate: toPercent(analytics.completionRate),
    recommendations: analytics.recommendations,
  };
};

const normalizeScenarioResponse = ({ aiOutput, fallback, analytics, topicTitle }) => {
  const mode = aiOutput?.mode === "evaluation" ? "evaluation" : "question";
  const evaluation = aiOutput?.evaluation || {};

  return {
    mode,
    topic: aiOutput?.topic || topicTitle,
    scenario: aiOutput?.scenario || fallback.scenario,
    question: aiOutput?.question || fallback.question,
    hints:
      Array.isArray(aiOutput?.hints) && aiOutput.hints.length
        ? aiOutput.hints.slice(0, 3)
        : fallback.hints,
    evaluation: {
      score:
        typeof evaluation.score === "number"
          ? Math.max(0, Math.min(100, Math.round(evaluation.score)))
          : fallback.evaluation.score,
      verdict:
        ["correct", "partially_correct", "incorrect"].includes(
          evaluation.verdict
        )
          ? evaluation.verdict
          : fallback.evaluation.verdict,
      strengths: Array.isArray(evaluation.strengths)
        ? evaluation.strengths
        : fallback.evaluation.strengths,
      gaps: Array.isArray(evaluation.gaps)
        ? evaluation.gaps
        : fallback.evaluation.gaps,
      misconceptions: Array.isArray(evaluation.misconceptions)
        ? evaluation.misconceptions
        : fallback.evaluation.misconceptions,
    },
    feedback: aiOutput?.feedback || fallback.feedback,
    nextRecommendation:
      aiOutput?.nextRecommendation || fallback.nextRecommendation,
    nextScenario: aiOutput?.nextScenario || fallback.nextScenario,
    clarityTopics:
      Array.isArray(aiOutput?.clarityTopics) && aiOutput.clarityTopics.length
        ? aiOutput.clarityTopics
        : analytics.clarityTopics,
    confusionTopics:
      Array.isArray(aiOutput?.confusionTopics) && aiOutput.confusionTopics.length
        ? aiOutput.confusionTopics
        : analytics.confusionTopics,
    studyTimeThisWeek:
      aiOutput?.studyTimeThisWeek || analytics.studyTimeThisWeek,
    completionRate: aiOutput?.completionRate || toPercent(analytics.completionRate),
    recommendations:
      Array.isArray(aiOutput?.recommendations) && aiOutput.recommendations.length
        ? aiOutput.recommendations.slice(0, 6)
        : analytics.recommendations,
  };
};

const chatWithStudyBuddy = async ({ userId, question, topicId, userAnswer }) => {
  const analytics = await getLearningAnalytics(userId);
  const topic = await getScenarioTopic(userId, topicId);
  const mode = userAnswer ? "evaluation" : "question";
  const userMessage =
    question ||
    (userAnswer
      ? `Evaluate my answer for topic: ${topic.topicTitle}`
      : `Generate a scenario for topic: ${topic.topicTitle}`);

  await ChatMessage.create({
    userId,
    role: "user",
    message: JSON.stringify({
      mode,
      question: userMessage,
      topicId: topic.topicId,
      topicTitle: topic.topicTitle,
      userAnswer: userAnswer || null,
    }),
    timestamp: new Date(),
  });

  const fallback = userAnswer
    ? buildFallbackEvaluation({
        analytics,
        topicTitle: topic.topicTitle,
        userAnswer,
      })
    : buildFallbackQuestion({
        analytics,
        topicTitle: topic.topicTitle,
      });

  let response = fallback;

  if (isLLMConfigured()) {
    try {
      await runStudyBuddySession({
        userId,
        sessionId: `sb_${userId}_${Date.now()}`,
        prompt: userMessage,
        fn: async (s) => {
          const aiOutput = await callLLM({
            systemPrompt:
              "You are an AI Study Buddy. Create scenario-based assessments and evaluate answers with supportive guidance. Return valid JSON only.",
            userPrompt: buildScenarioPrompt({
              analytics,
              topicTitle: topic.topicTitle,
              mode,
              userQuestion: userMessage,
              userAnswer,
            }),
            temperature: 0.25,
            asJson: true,
            traceContext: {
              agentType: "study_buddy",
              userId,
              session: s,
              feature: "study_buddy_chat_endpoint",
            },
          });

          response = normalizeScenarioResponse({
            aiOutput,
            fallback,
            analytics,
            topicTitle: topic.topicTitle,
          });
        },
      });
    } catch (error) {
      console.error("Study buddy scenario LLM failed, using fallback:", error.message);
    }
  }


  await ChatMessage.create({
    userId,
    role: "assistant",
    message: JSON.stringify(response),
    timestamp: new Date(),
  });

  return {
    ...response,
    topicId: topic.topicId,
    analyticsSnapshot: {
      engagementScore: analytics.engagementScore,
      progress: analytics.progress,
    },
  };
};

module.exports = {
  chatWithStudyBuddy,
};
