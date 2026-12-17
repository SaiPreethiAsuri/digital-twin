const Roadmap = require("../../models/Roadmap");
const RoadmapStep = require("../../models/RoadmapStep");
const User = require("../../models/User")
const UserRoadmap = require("../../models/UserRoadmap")
const UserTopicProgress = require("../../models/UserTopicProgress")
const Topic = require("../../models/Topic");
const { deriveStepStatusFromTopics } = require("../utils/stepStatus.util")
const { deriveRoadmapStatus } = require("../utils/roadmapStatus.util");
const { triggerSearchForTopic } = require("../services/contentSearch.service")
const { validateRoadmap } = require("../utils/roadmapValidator");
const { generateAgenticRoadmapWithMeta, generateRoadmapStepsWithMeta } = require("../services/ai.service");
const { generateRecommendations } = require("../services/learningEngine.service");
const { getGlobalStats } = require("../services/stats.service");
const Content = require("../../models/Content");

/* -------------------- HELPERS -------------------- */

const generateRoadmapId = () => "roadmap_" + Date.now();

const normalizeContentType = (value) => {
  if (!value) return null;
  const normalized = String(value).toLowerCase().trim();


  if (normalized === "hands-on" || normalized === "hands_on") {
    return "hands_on";
  }

  if (normalized === "conceptual" || normalized === "article" || normalized === "theoretical") {
    return "conceptual";
  }

  if (normalized === "visual" || normalized === "video") {
    return "visual";
  }

  return normalized;
};


const NO_STEPS_ERROR_MESSAGE =
  "No steps were generated for a roadmap. Please refine your goal or try a valid educational topic.";

const buildPreviewHttpResponse = (aiResponse, meta = {}) => {
  if (
    meta?.safetyRefusal ||
    !aiResponse ||
    !Array.isArray(aiResponse.steps) ||
    aiResponse.steps.length === 0
  ) {
    return {
      status: 422,
      body: {
        error: NO_STEPS_ERROR_MESSAGE,
        code: "NO_STEPS_GENERATED",
      },
    };
  }

  const validation = validateRoadmap(aiResponse);

  if (!validation.isValid) {
    return {
      status: 422,
      body: {
        error: "Invalid AI response",
        details: validation.errors,
      },
    };
  }

  return {
    status: 200,
    body: aiResponse,
  };
};

const previewRoadmap = async (req, res) => {
  try {
    const { title, difficulty = "beginner", userId, includeVideos = false } = req.body;

    if (!title || typeof title !== "string") {
      return res.status(400).json({
        error: "title is required and must be a string",
      });
    }

    const genFn =
      process.env.USE_AGENTIC_ROADMAP === "false"
        ? generateRoadmapStepsWithMeta
        : generateAgenticRoadmapWithMeta;

    const { roadmap: aiResponse, meta } = await genFn(title, difficulty, {
      includeVideos,
      traceContext: {
        userId: userId || "anonymous",
        sessionId: `rm_preview_${userId || "anon"}_${Date.now()}`,
      },
    });
    console.log("DEBUG AI Response:", JSON.stringify(aiResponse, null, 2));

    const outcome = buildPreviewHttpResponse(aiResponse, meta);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error("AI roadmap preview failed:", err);
    return res.status(500).json({
      error: "Failed to generate roadmap preview",
    });
  }
};

const enrollRoadmap = async (req, res) => {
  try {
    const { userId, roadmapPreview } = req.body;

    if (!userId || !roadmapPreview?.steps?.length) {
      return res.status(400).json({
        error: "Invalid enrollment request",
      });
    }

    const roadmapId = generateRoadmapId();

    /* ---------- CREATE ROADMAP ---------- */
    const roadmap = new Roadmap({
      roadmapId,
      title: roadmapPreview.title,
      stepIds: [],
    });

    await roadmap.save();

    const uniqueTopicIds = new Set();

    /* ---------- CREATE STEPS & TOPICS ---------- */
    for (const step of roadmapPreview.steps) {
      const stepId = `step_${roadmapId}_${step.stepOrder}`;
      roadmap.stepIds.push(stepId);

      const topicIds = [];

      for (const topic of step.topics) {
        topicIds.push(topic.topicId);
        uniqueTopicIds.add(topic.topicId);

        await Topic.updateOne(
          { topicId: topic.topicId },
          {
            $set: {
              topicId: topic.topicId,
              topicTitle: topic.topicTitle || topic.title || topic.topicId,
              aiRecommendedCategory: normalizeContentType(
                topic.aiRecommendedCategory
              ),
              aiSearchQuery: topic.aiSearchQuery,
            },
          },
          { upsert: true }
        );
      }

      await RoadmapStep.create({
        stepId,
        stepOrder: step.stepOrder,
        topicIds,
      });

      /* ---------- INIT USER TOPIC PROGRESS ---------- */
      for (const topicId of topicIds) {
        await UserTopicProgress.create({
          userId,
          roadmapId,
          stepId,
          topicId,
          status: "NOT_STARTED",
          lastAttemptResult: "NONE",
        });
      }
    }

    await roadmap.save();
    await UserRoadmap.create({ userId, roadmapId });

    /* ---------- HEAD-START CONTENT SEARCH (BLOCKING FOR STEP 1) ---------- */
    // Only block for topics in the FIRST step so the user has content immediately.
    const firstStepTopics = roadmapPreview.steps[0]?.topics?.map(t => t.topicId) || [];
    const otherTopics = Array.from(uniqueTopicIds).filter(tid => !firstStepTopics.includes(tid));

    console.log(`[Enroll] Synchronizing content for ${firstStepTopics.length} initial topics...`);
    await Promise.all(firstStepTopics.map(topicId => triggerSearchForTopic(topicId, roadmap.title, roadmapId)));

    /* ---------- BACKGROUND SEARCH (REMAINING TOPICS) ---------- */
    otherTopics.forEach(topicId => {
      triggerSearchForTopic(topicId, roadmap.title, roadmapId).catch(err => console.error(`Bg search failed for ${topicId}`, err));
    });

    return res.status(201).json({
      roadmapId,
      message: "Roadmap enrolled successfully. Your sanctuary is ready.",
    });

  } catch (error) {
    console.error("Enroll roadmap failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const fetchLearningData = async (req, res) => {
  const { roadmapId } = req.params;
  const { userId } = req.query;
  console.log(`[Heartbeat] >>> fetchLearningData CALLED <<< roadmapId=${roadmapId} | userId=${userId}`);
  
  try {
    const { getActiveWeights } = require("../utils/reward.util");
    const weights = await getActiveWeights();
    const globalStats = await getGlobalStats();

    /* ---------- VALIDATION ---------- */
    if (!roadmapId || !userId) {
      console.error(`[Heartbeat] ❌ Missing Params: roadmapId=${roadmapId}, userId=${userId}`);
      return res.status(400).json({
        error: "roadmapId (path) and userId (query) are required",
      });
    }

    let resolvedRoadmapId = roadmapId;
    if (roadmapId === "latest") {
        const latestEnrolled = await UserRoadmap.findOne({ userId }).sort({ enrolledAt: -1 }).lean();
        if (latestEnrolled) {
            resolvedRoadmapId = latestEnrolled.roadmapId;
            console.log(`[Heartbeat] 🔄 'latest' resolved to: ${resolvedRoadmapId}`);
        } else {
            return res.status(404).json({ error: "No roadmaps found for this user." });
        }
    }
    const roadmapIdToUse = resolvedRoadmapId; // Use this for all subsequent queries

    /* ---------- ENROLLMENT CHECK ---------- */
    const enrolled = await UserRoadmap.findOne({ userId, roadmapId: roadmapIdToUse });
    if (!enrolled) {
      console.warn(`[Roadmap Controller] ⚠️ User ${userId} not enrolled in ${roadmapIdToUse}. Auto-enrolling for development.`);
      await UserRoadmap.create({ userId, roadmapId: roadmapIdToUse, enrolledAt: new Date() });
    }

    /* ---------- FETCH ROADMAP ---------- */
    const roadmap = await Roadmap.findOne({ roadmapId: roadmapIdToUse });
    if (!roadmap) {
      return res.status(404).json({
        error: "Roadmap not found",
      });
    }

    /* ---------- FETCH STEPS ---------- */
    const steps = await RoadmapStep.find({
      stepId: { $in: roadmap.stepIds },
    }).sort({ stepOrder: 1 });

    const user = await User.findOne({ userId }).select("defaultContentTypes");
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    /* ---------- DYNAMIC PREFERENCE STREAK ---------- */
    const UserContentInteraction = require("../../models/UserContentInteraction");
    const recentInteractions = await UserContentInteraction.find({
        userId, roadmapId: roadmapIdToUse, result: "PASSED"
    }).sort({ createdAt: -1 }).limit(3).lean();
    
    let activeUserPref = normalizeContentType(user?.defaultContentTypes?.[0]) || "visual";
    
    if (recentInteractions.length === 3 && recentInteractions.every(i => i.contentType === recentInteractions[0].contentType)) {
        activeUserPref = normalizeContentType(recentInteractions[0].contentType);
        console.log(`[Roadmap Controller] 🚀 Detected 3-streak in ${activeUserPref}. Overriding default preference for UI ordering.`);
    }

    /* ---------- FETCH USER PROGRESS ---------- */
    const progressDocs = await UserTopicProgress.find({
      userId,
      roadmapId: roadmapIdToUse,
    });

    const progressMap = {};
    for (const p of progressDocs) {
      progressMap[`${p.stepId}_${p.topicId}`] = {
        status: p.status,
        lastAttemptResult: p.lastAttemptResult,
        activeRecommendations: p.activeRecommendations || [],
        effectiveContentId: p.effectiveContentId || null,
      };
    }

    /* ---------- COLLECT ALL TOPIC IDS ---------- */
    const allTopicIds = steps.flatMap(step => step.topicIds);

    /* ---------- FETCH ALL TOPICS IN ONE QUERY ---------- */
    const allTopics = await Topic.find({
      topicId: { $in: allTopicIds }
    }).select("topicId topicTitle aiRecommendedCategory");

    const topicMap = {};
    for (const topic of allTopics) {
      topicMap[topic.topicId] = topic; // store entire object
    }

    /* ---------- BUILD RESPONSE ---------- */
    /* ---------- ACTIVE STEP DETECTION ---------- */
    const activeStepIdx = steps.findIndex(s => {
      const sTopics = s.topicIds.map(tid => progressMap[`${s.stepId}_${tid}`]);
      return sTopics.some(p => !p || p.status !== "COMPLETED");
    });

    /* ---------- BUILD RESPONSE (PARALLEL) ---------- */
    const responseSteps = await Promise.all(steps.map(async (step, idx) => {
      const stepTopics = await Promise.all(step.topicIds.map(async (topicId) => {
        const progress = progressMap[`${step.stepId}_${topicId}`] || {
          status: "NOT_STARTED",
          lastAttemptResult: "NONE",
          activeRecommendations: [],
          effectiveContentId: null
        };

        // BRIDGE FIX: During research/testing, we want to populate EVERYTHING.
        const shouldSkipSearch = false;


        // 1. Fetch ALL available content for this topic from DB
        let dbContents = await Content.find({ topicId }).sort({ rankingScore: -1 }).lean();

        // --- 🚀 DISCOVERY & REFILL (PRE-SELECTION) ---
        const existingStylesInDb = new Set(dbContents.map(c => c.contentType));
        const isTopicFullyPopulated = existingStylesInDb.size >= 3;
        const isTopicEmpty = dbContents.length === 0;

        if (isTopicEmpty) {
          console.log(`[Roadmap Controller] 🚀 Blocking Discovery for EMPTY topic=${topicId}`);
          await generateRecommendations({
            userId,
            roadmapId: roadmapIdToUse,
            stepId: step.stepId,
            topicId,
            currentAttemptResult: progress.lastAttemptResult,
            skipSearch: false
          });
          dbContents = await Content.find({ topicId }).sort({ rankingScore: -1 }).lean();
        } else if (!isTopicFullyPopulated && !shouldSkipSearch) {
          const isCurrentlyActive = idx === activeStepIdx;
          if (isCurrentlyActive) {
            console.log(`[Roadmap Controller] 🎯 Priority Discovery for ACTIVE topic=${topicId}`);
            await generateRecommendations({
              userId,
              roadmapId: roadmapIdToUse,
              stepId: step.stepId,
              topicId,
              currentAttemptResult: progress.lastAttemptResult,
              skipSearch: false
            });
            dbContents = await Content.find({ topicId }).sort({ rankingScore: -1 }).lean();
          } else {
            console.log(`[Roadmap Controller] 🔄 Background refill for partial topic=${topicId}`);
            generateRecommendations({
              userId,
              roadmapId: roadmapIdToUse,
              stepId: step.stepId,
              topicId,
              currentAttemptResult: progress.lastAttemptResult,
              skipSearch: false
            }).catch(err => console.error(`[Background Refill Error]`, err.message));
          }
        }

        // 2. Build the 3-Style Library (Visual, Conceptual, Hands-on)
        const styles = ["visual", "conceptual", "hands_on", "article"];
        const finalContents = [];
        const existingStyles = new Set();

        // Identify the target style and pivot status from the AI Brain
        // activeRecommendations may be stored in full format (contentType) or compact format (style) from MEMORY LOCK
        const aiBrainTarget = progress.activeRecommendations?.[0];
        const targetStyle = aiBrainTarget?.category || aiBrainTarget?.style || aiBrainTarget?.contentType;

        const isPivotActive = aiBrainTarget?.pathLabel?.includes("Pivot") ||
                              aiBrainTarget?.pathLabel?.includes("Strategy") ||
                              aiBrainTarget?.pathLabel?.includes("Momentum") ||
                              aiBrainTarget?.pathLabel?.includes("Mastery Check") ||
                              progress.lastAttemptResult === "FAILED" ||
                              progress.lastAttemptResult === "STRENGTHENING";

        // Resolve the locked effective content once — only used for its own style slot
        const effectiveContent = progress.effectiveContentId
          ? dbContents.find(c => c.contentId === progress.effectiveContentId)
          : null;

        const userPref = activeUserPref;
        let hasTaggedPreferred = false;

        for (const style of styles) {
          let match = null;

          // Priority 1: Locked effective content — only applies when iterating its own style
          if (effectiveContent && normalizeContentType(effectiveContent.contentType) === style) {
            match = effectiveContent;
          }

          // Priority 2: Target style during an active pivot
          if (!match && style === targetStyle) {
            match = dbContents.find(c =>
              (c.contentType === style || c.contentCategory === (style === 'hands_on' ? 'hands-on' : style)) &&
              !existingStyles.has(c.contentId)
            );
          }

          // Priority 3: Normal style discovery
          if (!match) {
            match = dbContents.find(c =>
              (c.contentType === style || c.contentCategory === (style === 'hands_on' ? 'hands-on' : style)) &&
              !existingStyles.has(style) &&
              !existingStyles.has(c.contentId)
            );
          }

          if (match && !existingStyles.has(match.contentId)) {
            existingStyles.add(match.contentId);
            existingStyles.add(style);

            const isAIPreferred = (match.contentId === progress.effectiveContentId) || (isPivotActive && style === targetStyle);
            const isUserPreferred = !isAIPreferred && !hasTaggedPreferred && style === userPref;
            if (isUserPreferred) hasTaggedPreferred = true;

            // Preserve AI reasoning from active recommendations (full or compact format)
            const recMatch = progress.activeRecommendations?.find(r =>
              r.contentId === match.contentId || r.category === style || r.style === style
            );

            finalContents.push({
              ...match,
              isEffective: isAIPreferred,
              pathType: isAIPreferred ? "AI_RECOMMENDED" : (isUserPreferred ? "USER_PREFERRED" : "OPTIONAL_CONTEXT"),
              pathLabel: isAIPreferred ? (recMatch?.pathLabel || "Refined Strategy") : null,
              pathDesc: isAIPreferred ? (recMatch?.pathDesc || "Optimized approach based on performance") : null
            });
          }
        }
        // 3. Selection Summary
        // 4. Triple-Strategy Hardening (AI Pivot, User Preference, Web Article)
        const streamlinedContents = [];
        const aiItem = finalContents.find(c => c.pathType === "AI_RECOMMENDED");
        const preferredItem = finalContents.find(c => c.pathType === "USER_PREFERRED");
        const webArticle = finalContents.find(c => c.pathType === "TECHNICAL_ARTICLE");
        
        // Slot 1: THE HIGHLIGHT
        // If pivot is active, AI MUST be Slot 1.
        if (isPivotActive && aiItem) {
          console.log(`[Roadmap Controller] 🎯 PIVOT HIGHLIGHT: Forcing ${aiItem.contentType} into Slot 1 for topic ${topicId}`);
          streamlinedContents.push({ ...aiItem, isEffective: true });
        } else if (preferredItem) {
          // Normal case: User Preference is the highlight
          console.log(`[Roadmap Controller] 👤 PREFERENCE HIGHLIGHT: Slot 1 = ${preferredItem.contentType} for topic ${topicId}`);
          streamlinedContents.push({ ...preferredItem, isEffective: true });
        } else if (aiItem) {
          console.log(`[Roadmap Controller] 🤖 AI FALLBACK: Slot 1 = ${aiItem.contentType} for topic ${topicId}`);
          streamlinedContents.push({ ...aiItem, isEffective: true });
        }

        const usedIds = new Set(streamlinedContents.map(c => c.contentId));
        const usedStyles = new Set(streamlinedContents.map(c => c.contentType));

        // Slot 2: THE ALTERNATIVE (Opposite of Slot 1)
        const firstWasAi = streamlinedContents[0]?.pathType === "AI_RECOMMENDED";
        let secondCandidate = firstWasAi ? preferredItem : aiItem;
        
        // 🛡️ OVERLAP SHIELD: If Slot 2 mirrors Slot 1 style, find a different candidate
        if (secondCandidate && usedStyles.has(secondCandidate.contentType)) {
            console.log(`[Roadmap Controller] 🛡️ Overlap Shield: Slot 2 style ${secondCandidate.contentType} mirrors Slot 1. Shifting...`);
            secondCandidate = finalContents.find(c =>
                !usedStyles.has(c.contentType) &&
                c.pathType !== "TECHNICAL_ARTICLE"
            );
        }

        // 🛡️ NULL FALLBACK: When neither aiItem nor preferredItem filled Slot 2, use any unused item
        if (!secondCandidate) {
            secondCandidate = finalContents.find(c =>
                !usedIds.has(c.contentId) && !usedStyles.has(c.contentType)
            );
        }

        if (secondCandidate && !usedIds.has(secondCandidate.contentId)) {
           streamlinedContents.push({ ...secondCandidate, isEffective: false });
           usedIds.add(secondCandidate.contentId);
           usedStyles.add(secondCandidate.contentType);
        }

        // Slot 3+: Fill with remaining (Article, Optional)
        const remaining = [
            webArticle, 
            ...finalContents.filter(c => c.pathType === "OPTIONAL_CONTEXT")
        ];

        for (const candidate of remaining) {
          if (streamlinedContents.length >= 3) break;
          if (candidate && !usedIds.has(candidate.contentId)) {
            streamlinedContents.push({ ...candidate, isEffective: false });
            usedIds.add(candidate.contentId);
          }
        }

        console.log(`[Roadmap Controller] ✅ Triple-Strategy Sync for ${topicId}: ${streamlinedContents.length} items`);

        // --- 🏎️ FINAL COMPETITIVE RE-ORDERING ---
        const w = weights || {};
        const pWeights = [
            parseFloat(w.masteryWeight || 0),
            parseFloat(w.confusionWeight || 0),
            parseFloat(w.strategyWeight || 0),
            parseFloat(w.difficultyWeight || 0),
            parseFloat(w.loopWeight || 0)
        ];
        const maxW = Math.max(...pWeights);
        const isCompActive = parseFloat(w.loopWeight || 0) === maxW && maxW > 0;

        if (isCompActive && streamlinedContents.length > 1) {
            console.log(`[Roadmap Controller] 🏎️ Competitive Mode Active (Loop dominant) for topic ${topicId}`);
            
            // 1. Sort by ascending duration
            streamlinedContents.sort((a, b) => {
                const durA = typeof a.durationSeconds === 'number' ? a.durationSeconds : 300;
                const durB = typeof b.durationSeconds === 'number' ? b.durationSeconds : 300;
                return durA - durB;
            });
            
            // 2. Adaptive Highlighting: If failed, pick the NEXT shortest
            const isFailure = progress.lastAttemptResult === "FAILED" || progress.lastAttemptResult === "STRENGTHENING";
            let highlightIdx = 0;

            if (isFailure) {
                // Find what they just tried (using effectiveContentId or activeRecommendations)
                const failedContentId = progress.effectiveContentId;
                const failedIdx = streamlinedContents.findIndex(c => c.contentId === failedContentId);
                
                // If they failed the current one, move to the next one in the sorted list
                if (failedIdx !== -1 && failedIdx < streamlinedContents.length - 1) {
                    highlightIdx = failedIdx + 1;
                    console.log(`[Engine] 🏎️ Failure detected on slot ${failedIdx}. Pivoting to NEXT shortest (Slot ${highlightIdx})`);
                }
            }

            // 3. Mark the winner and update labels
            streamlinedContents.forEach((c, i) => {
              const isSelected = (i === highlightIdx);
              c.isEffective = isSelected;
              c.pathType = isSelected ? "AI_RECOMMENDED" : "OPTIONAL_CONTEXT";
              
              if (isSelected) {
                c.pathLabel = isFailure ? "Optimized Recovery" : "Competitive Sprint Mode";
                c.pathDesc = isFailure 
                    ? `Pivoting to the next most efficient ${Math.floor((c.durationSeconds || 300) / 60)}m path.`
                    : `Optimal high-speed path selected based on ${Math.floor((c.durationSeconds || 300) / 60)}m duration.`;
              }
            });
        }

        // 🛡️ MEMORY LOCK: Save these recommendations so the AI Engine knows what was visible
        UserTopicProgress.updateOne(
          { userId, roadmapId: roadmapIdToUse, topicId },
          { 
            $set: { 
              activeRecommendations: streamlinedContents.map(c => ({
                contentId: c.contentId,
                style: c.contentType,
                pathLabel: c.pathLabel,
                pathType: c.pathType
              }))
            } 
          },
          { upsert: true }
        ).catch(err => console.error(`[Memory Lock Error]`, err.message));

        console.log(`[Roadmap Controller] ✅ Triple-Strategy Sync for ${topicId}: ${streamlinedContents.length} items`);

        return {
          topicId,
          topicTitle: topicMap[topicId]?.topicTitle || topicId,
          aiRecommendedCategory: topicMap[topicId]?.aiRecommendedCategory || null,
          progress,
          contents: streamlinedContents,
        };
      }));

      return {
        stepId: step.stepId,
        stepOrder: step.stepOrder,
        topics: stepTopics,
        status: deriveStepStatusFromTopics(stepTopics),
        progressPercent: stepTopics.length > 0 ? (stepTopics.filter((t) => t.progress?.status === 'COMPLETED').length / stepTopics.length) * 100 : 0
      };

    }));

    // Post-process locking logic (Locked steps depend on previous step completion)
    for (let i = 1; i < responseSteps.length; i++) {
      if (responseSteps[i - 1].status !== "COMPLETED") {
        responseSteps[i].status = "LOCKED";
      }
    }

    const { getUserStats } = require("../utils/userStats.util");
    const RewardLog = require("../../models/RewardLog");

    const [updatedUserStats, rewardHistory] = await Promise.all([
      getUserStats(userId, roadmapIdToUse),
      RewardLog.find({ userId, roadmapId: roadmapIdToUse }).sort({ createdAt: -1 }).limit(5).lean()
    ]);

    const roadmapStatus = deriveRoadmapStatus(steps, progressDocs);

    /* ---------- FINAL RESPONSE ---------- */
    return res.status(200).json({
      roadmapId: roadmapIdToUse,
      title: roadmap.title,
      steps: responseSteps,
      status: roadmapStatus,
      learnerProfile: updatedUserStats,
      rewardHistory
    });

  } catch (error) {
    console.error("Fetch learning data failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const getUserRoadmaps = async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: "userId is required" });

    const enrollments = await UserRoadmap.find({ userId });
    const roadmapIds = enrollments.map((e) => e.roadmapId);

    const [roadmaps, progressDocs] = await Promise.all([
      Roadmap.find({ roadmapId: { $in: roadmapIds } }).lean(),
      UserTopicProgress.find({ userId, roadmapId: { $in: roadmapIds } }).lean()
    ]);

    const roadmapsWithProgress = await Promise.all(
      roadmaps.map(async (rm) => {
        const steps = await RoadmapStep.find({ stepId: { $in: rm.stepIds } })
          .sort({ stepOrder: 1 })
          .lean();

        let completedSteps = 0;
        steps.forEach((step) => {
          const isStepDone = step.topicIds.every((topicId) => {
            const p = progressDocs.find(
              (p) =>
                p.roadmapId === rm.roadmapId &&
                p.stepId === step.stepId &&
                p.topicId === topicId
            );
            return p?.status === "COMPLETED";
          });
          if (isStepDone) completedSteps++;
        });

        return {
          ...rm,
          totalSteps: steps.length,
          completedSteps,
          status: deriveRoadmapStatus(steps, progressDocs.filter(p => p.roadmapId === rm.roadmapId))
        };
      })
    );

    return res.status(200).json(roadmapsWithProgress);
  } catch (err) {
    console.error("getUserRoadmaps failed:", err);
    return res.status(500).json({ error: "Internal error" });
  }
};

const unenrollRoadmap = async (req, res) => {
  try {
    const { userId, roadmapId } = req.body;
    if (!userId || !roadmapId) {
      return res.status(400).json({ error: "userId and roadmapId are required" });
    }

    await UserRoadmap.deleteOne({ userId, roadmapId });
    await UserTopicProgress.deleteMany({ userId, roadmapId });

    return res.status(200).json({ message: "Unenrolled successfully" });
  } catch (err) {
    console.error("Unenroll failed:", err);
    return res.status(500).json({ error: "Internal error" });
  }
};

module.exports = {
  previewRoadmap,
  buildPreviewHttpResponse,
  NO_STEPS_ERROR_MESSAGE,
  enrollRoadmap,
  fetchLearningData,
  getUserRoadmaps,
  unenrollRoadmap
};
