const User = require("../../models/User");
const Content = require("../../models/Content");
const UserContentInteraction = require("../../models/UserContentInteraction");


// Used for confusion matric as well as  used for determining if te user completed a particular content or not , this will be considered a reward point for a certain proposed strategy

/* ---------- HELPERS ---------- */
const generateInteractionId = () =>
  "interaction_" +
  Date.now() +
  "_" +
  Math.random().toString(36).slice(2, 8);

const startContent = async (req, res) => {
  const { userId, topicId, contentId } = req.body;
  console.log(`[Content Controller] 📥 UI Interaction: User ${userId} is starting content ${contentId} for topic ${topicId}`);
  try {
    const {
      roadmapId,
      stepId,
      wasRecommended,
      rankingScore,
      modelUsed,
    } = req.body;

    /* ---------- VALIDATION ---------- */
    if (
      !userId ||
      !roadmapId ||
      !stepId ||
      !topicId ||
      !contentId
    ) {
      return res.status(400).json({
        error:
          "userId, roadmapId, stepId, topicId and contentId are required",
      });
    }

    /* ---------- USER CHECK ---------- */
    const user = await User.findOne({ userId });
    if (!user) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    /* ---------- CONTENT CHECK ---------- */
    const content = await Content.findOne({ contentId });
    if (!content) {
      return res.status(404).json({
        error: "Content not found",
      });
    }

    if (content.topicId !== topicId) {
      return res.status(400).json({
        error: "contentId does not belong to the provided topicId",
      });
    }

    /* ---------- CREATE INTERACTION ---------- */
    const interactionPayload = {
      interactionId: generateInteractionId(),
      userId,
      roadmapId,
      stepId,
      topicId,
      contentId,
      contentType: content.contentType,
      startedAt: new Date(),
      result: "VIEWED",
      wasRecommended: Boolean(wasRecommended)
    };

    if (typeof rankingScore === "number") {
      interactionPayload.rankingScore = rankingScore;
    }

    interactionPayload.modelUsed =
      modelUsed === "ML" || modelUsed === "RULE"
        ? modelUsed
        : "UNKNOWN";

    const interaction = await UserContentInteraction.create(
      interactionPayload
    );

    /* ---------- SYNC EFFECTIVE SELECTION ---------- */
    // This anchors the user's click to the "Active Slot" so the simulator knows what to record
    const UserTopicProgress = require("../../models/UserTopicProgress");
    await UserTopicProgress.updateOne(
      { userId, roadmapId, topicId },
      { $set: { effectiveContentId: contentId } }
    ).catch(err => console.error(`[Content Controller] ⚠️ Selection Sync Failed:`, err.message));

    console.log(`[Content Controller] ⚓ Selection Anchored: ${contentId} is now the effective content for ${topicId}`);

    /* ---------- RESPONSE ---------- */
    return res.status(201).json({
      interactionId: interaction.interactionId,
      startedAt: interaction.startedAt,
    });
  } catch (error) {
    console.error("Start content failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const endContent = async (req, res) => {
  try {
    const { 
      interactionId,
      quizScore,
      durationSeconds: manualDuration,
      result: manualResult
    } = req.body;

    /* ---------- VALIDATION ---------- */
    if (!interactionId) {
      return res.status(400).json({
        error: "interactionId is required",
      });
    }

    /* ---------- FETCH INTERACTION ---------- */
    const interaction = await UserContentInteraction.findOne({
      interactionId,
    });

    if (!interaction) {
      return res.status(404).json({
        error: "Interaction not found",
      });
    }

    /* ---------- IDEMPOTENCY CHECK ---------- */
    if (interaction.endedAt && !manualResult) {
      return res.status(200).json({
        interactionId,
        durationSeconds: interaction.durationSeconds,
      });
    }

    /* ---------- FINALIZE INTERACTION (SIMULATION ENHANCED) ---------- */
    const endedAt = new Date();
    const durationMs = endedAt - interaction.startedAt;
    const computedDuration = Math.max(Math.floor(durationMs / 1000), 1);

    interaction.endedAt = endedAt;
    interaction.durationSeconds = manualDuration !== undefined ? manualDuration : computedDuration;
    
    if (quizScore !== undefined) interaction.quizScore = Number(quizScore);
    if (manualResult) interaction.result = manualResult;

    await interaction.save();

    // 🏆 AI ENGINE BRIDGE: Update user topic progress automatically
    if (interaction.result === "PASSED" || interaction.result === "FAILED") {
        const learningEngine = require("../services/learningEngine.service");
        try {
            await learningEngine.processTopicResult({
                userId: interaction.userId,
                roadmapId: interaction.roadmapId,
                stepId: interaction.stepId,
                topicId: interaction.topicId,
                interactionId: interaction.interactionId,
                result: interaction.result,
                quizScore: interaction.quizScore,
                durationSeconds: interaction.durationSeconds
            });
            console.log(`[Content Controller] ✅ AI Engine synchronized for topic: ${interaction.topicId}`);
        } catch (engineErr) {
            console.error(`[Content Controller] ⚠️ Engine Sync Failed:`, engineErr.message);
        }
    }

    return res.status(200).json({
      interactionId: interaction.interactionId,
      durationSeconds: interaction.durationSeconds,
      quizScore: interaction.quizScore,
      result: interaction.result,
      message: "Interaction finalized and simulated data captured.",
    });
  } catch (error) {
    console.error("End content failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const refreshTopicContent = async (req, res) => {
  try {
    const { topicId } = req.params;
    const { roadmapId } = req.body;

    if (!topicId) {
      return res.status(400).json({ error: "topicId is required" });
    }

    // 1. Wipe old videos entirely from MongoDB for this topic
    const Content = require("../../models/Content");
    await Content.deleteMany({ topicId });

    // 2. Wipe the user's cached topic recommendations so UI is forced to rebuild
    const UserTopicProgress = require("../../models/UserTopicProgress");
    await UserTopicProgress.updateMany(
      { topicId },
      { $set: { activeRecommendations: [] } }
    );

    // 3. Find the roadmap string context for the new query builder
    const Roadmap = require("../../models/Roadmap");
    let contextTitle = "";
    
    // If roadmapId is provided, use it. Otherwise, look for any roadmap containing this topicId
    const query = roadmapId ? { roadmapId } : { stepIds: { $in: [topicId] } };
    const roadmapDoc = await Roadmap.findOne(query).select("title").lean();
    if (roadmapDoc) contextTitle = roadmapDoc.title;

    // 4. Trigger the new robust YouTube Search Engine mechanism!
    const { triggerSearchForTopic } = require("../services/contentSearch.service");
    await triggerSearchForTopic(topicId, contextTitle);

    return res.status(200).json({
      message: "Successfully flushed old videos and aggressively refreshed YouTube DB cache for topic!"
    });
  } catch (error) {
    console.error("Refresh content failed:", error);
    return res.status(500).json({
      error: "Internal server error during refresh",
    });
  }
};

module.exports = {
  startContent,
  endContent,
  refreshTopicContent
};
