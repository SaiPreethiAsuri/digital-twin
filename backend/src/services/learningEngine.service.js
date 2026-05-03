const mongoose = require("mongoose");
const User = require("../../models/User");
const Topic = require("../../models/Topic");
const Content = require("../../models/Content");
const RewardLog = require("../../models/RewardLog");
const UserTopicProgress = require("../../models/UserTopicProgress");
const UserContentInteraction = require("../../models/UserContentInteraction");
const Roadmap = require("../../models/Roadmap");
const { getUserStats } = require("../utils/userStats.util");
const { computeStepReward } = require("../utils/reward.util");
const { applyPersonalization } = require("../utils/recommendation.util");

const normalizeContentType = (value) => {
  if (!value) return "visual";
  const normalized = String(value).toLowerCase().trim();

  if (normalized === "hands_on" || normalized === "hands-on") return "hands_on";
  if (normalized === "conceptual" || normalized === "theoretical") return "conceptual";
  if (normalized === "visual") return "visual";
  if (normalized === "hybrid" || normalized === "adaptive") return "hybrid";

  // 🛡️ HARD GUARD: Fallback for malformed strings like 'visualtual'
  if (normalized.includes("visual")) return "visual";
  return "conceptual";
};

const createEngineError = (code, status, message) => {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
};

const generateRecommendations = async ({
  userId,
  roadmapId,
  topicId,
  userStats = null,
  globalStats = {},
  maxResults = 3,
  skipSearch = false, // 🔥 NEW: Optimization to skip YouTube on bulk loads
  currentAttemptResult = null, // 🔥 NEW: Fixes race condition where progress isn't saved before querying
  lastAttemptStyle = null,
  weights = null,
  pivotReasonContext = null
}) => {
  const [topic, user, roadmap, currentProgress] = await Promise.all([
    Topic.findOne({ topicId }).lean(),
    User.findOne({ userId }).select("defaultContentTypes name").lean(),
    Roadmap.findOne({ roadmapId }).select("title steps").lean(),
    UserTopicProgress.findOne({ userId, topicId }).select("activeRecommendations").lean()
  ]);

  if (!topic) return [];

  const rawAiCat = normalizeContentType(topic.aiRecommendedCategory);
  let aiCategory = rawAiCat === "hybrid" ? "visual" : rawAiCat;
  let pivotReason = null;

  // 🏃‍♂️ SUCCESS MOMENTUM (3-STREAK): If user wins with a style 3 times, it becomes the new #1
  const recentInts = await UserContentInteraction.find({ userId })
    .sort({ createdAt: -1 })
    .limit(3)
    .lean();

  if (recentInts.length === 3 && recentInts.every(i => i.result === "PASSED" && normalizeContentType(i.contentType) === normalizeContentType(recentInts[0].contentType))) {
      const winnerStyle = normalizeContentType(recentInts[0].contentType);
      const currentPref = normalizeContentType(user?.defaultContentTypes?.[0]);
      
      if (winnerStyle !== currentPref) {
          console.log(`[Engine] 🚀 Success Streak Detected: User won with ${winnerStyle} 3 times. Updating preference from ${currentPref} -> ${winnerStyle}`);
          const User = require("../../models/User");
          await User.findOneAndUpdate({ userId }, { $set: { "defaultContentTypes.0": winnerStyle } });
          aiCategory = winnerStyle;
          pivotReason = "Proven Success Pattern";
      }
  }
  
  // 🔥 FAILURE PIVOT (3-STREAK): If user fails 3 times in a row, force a style shift
  const recentFailures = recentInts.filter(i => i.result === "FAILED" || i.result === "STRENGTHENING");
  const isFailureStreak = recentFailures.length >= 3 && 
                         recentFailures.slice(0, 3).every(i => normalizeContentType(i.contentType) === normalizeContentType(recentFailures[0].contentType));

  if (isFailureStreak || currentAttemptResult === "FAILED" || currentAttemptResult === "STRENGTHENING") {
    // If it's a 2-streak failure, we MUST pivot. 
    // If it's just 1 failure, we might still pivot if it's a "Critical Mastery" check
    let pivotBaseCategory = lastAttemptStyle ? normalizeContentType(lastAttemptStyle) : aiCategory;
    
    const pivotMap = {
      "visual": "hands_on",
      "hands_on": "conceptual",
      "conceptual": "visual"
    };
    
    let targetCategory = pivotMap[pivotBaseCategory] || "hands_on";
    const currentPref = normalizeContentType(user?.defaultContentTypes?.[0]);
    const isExplicitFailure = currentAttemptResult === "FAILED";

    // 🛡️ FRESHNESS GUARD: Don't pivot to something the user was ALREADY looking at (Unless they explicitly failed)
    if (!isExplicitFailure) {
        const prevRecommendations = currentProgress?.activeRecommendations || [];
        const visibleStyles = prevRecommendations.map(r => normalizeContentType(r.style));
        
        if (visibleStyles.includes(targetCategory)) {
            console.log(`[Engine] 🛡️ Freshness Guard: Skipping ${targetCategory} (already visible).`);
            targetCategory = pivotMap[targetCategory] || "hands_on";
        }

        // 🛡️ PREFERENCE-AWARE PIVOT: Never pivot to what the user already prefers
        if (targetCategory === currentPref) {
            console.log(`[Engine] 🛡️ Preference Guard: Skipping ${targetCategory} (user preference).`);
            targetCategory = pivotMap[targetCategory] || "hands_on";
        }
    } else {
        console.log(`[Engine] 🎯 Failure Pivot: Overriding guards to force pedagogical shift to ${targetCategory}`);
    }

    // 🏆 FINAL ANTI-LOOP: Ensure we NEVER land back on the style that just failed
    if (targetCategory === pivotBaseCategory) {
        targetCategory = pivotMap[targetCategory] || "hands_on";
    }

    // 🔥 PIVOT SHIELD: Force the new category and lock it
    aiCategory = targetCategory;
    
    // 🛡️ ANTI-LOOP GUARD: Ensure we NEVER pivot back to the style that just failed
    // 🚀 STRATEGY OVERRIDE: If Strategy Weight is high, prioritize Success Momentum
    const isStrategyFirst = (weights?.strategyWeight || 0) >= 0.50;
    const { getUserStats } = require("../utils/userStats.util");
    const stats = await getUserStats(userId, roadmapId);

    if (isStrategyFirst && stats.bestCategory && isFailureStreak) {
        console.log(`[Engine] 🚀 Strategy Override: Promoting ${stats.bestCategory} due to high strategy weight and failure streak.`);
        aiCategory = stats.bestCategory;
        pivotReason = "Proven Success Pattern";
    }

    if (isFailureStreak && !pivotReason) {
        pivotReason = `Fixed Failure Pivot: ${pivotBaseCategory.replace('_', ' ')} → ${aiCategory.replace('_', ' ')}`;
    } else if (currentAttemptResult === "FAILED" && !pivotReason) {
        pivotReason = `Refined Strategy: trying ${aiCategory.replace('_', ' ')} (Hard Override)`;
    } else if (currentAttemptResult === "STRENGTHENING") {
        if (pivotReasonContext?.toLowerCase().includes("challenge") || pivotReasonContext?.toLowerCase().includes("rushed")) {
            pivotReason = "Engagement Pivot";
        } else {
            pivotReason = "Solidify Mastery";
        }
    }
  } else {
    // 🛡️ HISTORY HOOK: If they skimmed the PREVIOUS topic, nudge them to slow down here
    const prevProgress = await UserTopicProgress.findOne({ 
        userId, 
        roadmapId, 
        status: "COMPLETED" 
    }).sort({ updatedAt: -1 }).lean();

    if (prevProgress?.lastAttemptResult === "STRENGTHENING") {
        console.log(`[Engine] 🕵️ Skim Detection: User rushed previous topic. Nudging style for ${topicId}`);
        const nudgeMap = { "visual": "conceptual", "hands_on": "conceptual", "conceptual": "visual" };
        aiCategory = nudgeMap[aiCategory] || "conceptual";
        pivotReason = "Cognitive Depth Adjustment";
    }
  }


  const rawUserCat = normalizeContentType(user?.defaultContentTypes?.[0]);
  let userCategory = rawUserCat;

  if (userCategory === "hybrid" || !userCategory) {
    // 🧠 DATA-DRIVEN HYBRID: Find the style where the user performs best
    const { getUserStats } = require("../utils/userStats.util");
    const stats = await getUserStats(userId, roadmapId);
    
    // Find the style with the highest success rate (excluding the one AI already chose AND the one that just failed)
    let bestStyle = "visual";
    let maxRate = -1;
    
    // 🛡️ FAILURE FILTER: Don't pick the style that the user just struggled with
    const styleToAvoid = (currentAttemptResult === "FAILED" || currentAttemptResult === "STRENGTHENING") 
        ? normalizeContentType(lastAttemptStyle) 
        : null;

    for (const [style, rate] of Object.entries(stats.categorySuccessRates || {})) {
        if (style !== aiCategory && style !== styleToAvoid && rate > maxRate) {
            maxRate = rate;
            bestStyle = style;
        }
    }
    
    // 🛡️ UNIQUENESS GUARD: Hybrid mode must NEVER mirror the AI choice
    if (bestStyle === aiCategory || bestStyle === styleToAvoid) {
        bestStyle = ["visual", "conceptual", "hands_on", "article"].find(c => c !== aiCategory && c !== styleToAvoid) || "visual";
    }

    // If no data yet, fallback to the complementary mapping
    if (maxRate <= 0) {
        const complementaryMapping = {
            "visual": "hands_on",
            "conceptual": "visual",
            "hands_on": "conceptual"
        };
        userCategory = complementaryMapping[aiCategory] || "hands_on";
    } else {
        userCategory = bestStyle;
    }
  } else {
    // 🛡️ UNIVERSAL OVERLAP SHIELD: Even for single-style preferences, don't mirror the AI choice
    if (userCategory === aiCategory) {
        console.log(`[Engine] 🛡️ Overlap Shield: Shifting preference from ${userCategory} (AI already using it).`);
        const fallbackMapping = {
            "visual": "hands_on",
            "conceptual": "visual",
            "hands_on": "conceptual"
        };
        userCategory = fallbackMapping[aiCategory] || "hands_on";
    }
  }

  const allCategories = ["visual", "conceptual", "hands_on", "article"];
  const optionalCategory = allCategories.find(c => c !== aiCategory && c !== userCategory) || 
                          (aiCategory === "visual" ? "conceptual" : "visual");

  const paths = [
    { 
      type: "AI_RECOMMENDED", 
      category: aiCategory, 
      label: pivotReason === "Proven Success Pattern" ? "Learning Momentum" : 
             (pivotReason === "Solidify Mastery" ? "Solidify Mastery" : 
             (pivotReason === "Engagement Pivot" ? "Fresh Perspective" : 
             (pivotReason ? "Refined Strategy" : "AI Recommendation"))), 
      desc: pivotReason === "Proven Success Pattern" 
        ? `Capitalizing on your ${aiCategory.replace("_", " ")} success streak` 
        : (pivotReason === "Solidify Mastery" ? `Verifying technical depth with a complementary ${aiCategory.replace("_", " ")} style` : 
          (pivotReason === "Engagement Pivot" ? `Finding your optimal challenge: let's try a ${aiCategory.replace("_", " ")} approach` : 
          (pivotReason ? `${pivotReason}: testing ${aiCategory.replace("_", " ")} approach` : `Personalized ${aiCategory.replace("_", " ")} strategy based on your mastery`))),
      reason: pivotReason 
    },
    { 
      type: "USER_PREFERRED", 
      // DIVERSITY FIX: If user category matches AI category, use the optional category to ensure 3 unique items.
      category: userCategory === aiCategory ? optionalCategory : userCategory, 
      label: "Your Hybrid Choice", 
      desc: `A complementary ${userCategory.replace("_", " ")} resource for balanced learning` 
    },
    { type: "TECHNICAL_ARTICLE", category: "article", label: "Documentation & Theory", desc: "High-precision technical article for deep conceptual understanding" }
  ];


  const results = [];
  const usedVideoIds = new Set();
  const usedArticleIds = new Set();
  const roadmapTitle = roadmap?.title || "";

  console.log(`[Engine] generateRecommendations for topicId=${topicId} | Triple-Strategy Mode`);

  for (const path of paths) {
    try {
      console.log(`[Engine] Processing path=${path.type} strategy=${path.category}`);
      
      // --- SPECIAL HANDLING FOR ARTICLES ---
      if (path.category === "article") {
          const { searchWebArticles } = require("./serper.service");
          
          // Check DB first
          let article = await Content.findOne({ topicId, contentType: "article" }).sort({ rankingScore: -1 }).lean();
          
          if (!article && !skipSearch) {
              console.log(`[Engine] 🌐 Hunting for missing article for topic ${topicId}...`);
              const { searchWebArticles } = require("./serper.service");
              const webResults = await searchWebArticles(topic.topicTitle || topicId, topicId);
              article = webResults[0];
          }

          if (article) {
              results.push({
                  ...article,
                  pathType: path.type,
                  pathLabel: path.label,
                  pathDesc: path.desc,
                  hostname: article.hostname || new URL(article.contentLink).hostname
              });
              continue; // Skip video logic for this path
          }
      }

      // 🏎️ COMPETITIVE MODE: If loopWeight is dominant, prioritize shorter content
      const w = weights || {};
      const pWeights = [parseFloat(w.masteryWeight||0), parseFloat(w.confusionWeight||0), parseFloat(w.strategyWeight||0), parseFloat(w.difficultyWeight||0), parseFloat(w.loopWeight||0)];
      const maxW = Math.max(...pWeights);
      const isCompActive = parseFloat(w.loopWeight || 0) === maxW && maxW > 0;
      
      const sortCriteria = isCompActive ? { durationSeconds: 1 } : { rankingScore: -1 };
      
      console.log(`[Engine] Style=${path.category} | CompetitiveMode=${isCompActive} | Sorting:`, sortCriteria);

      // 1. Try DB first (find first one that wasn't used in a previous path)
      const dbDoc = await Content.find({ 
        topicId, 
        $or: [
          { contentType: path.category },
          { contentCategory: path.category },
          { contentCategory: path.category.replace("_", "-") } 
        ]
      })
        .sort(sortCriteria)
        .lean();

      let content = dbDoc.find(c => {
        const vidId = c.contentLink.split('v=')[1]?.split('&')[0];
        return !usedVideoIds.has(vidId);
      });

      // 2. If no unique DB content, try YouTube
      if (!content && !skipSearch) {
        console.log(`[Engine] Style=${path.category} NOT found in DB. Triggering YouTube Search.`);
        const { searchYouTubeOptimized } = require("./youtube.service");
        
        // Identify Step Title for Tri-Level Context anchoring
        const stepTitle = roadmap?.steps?.find(s => s.topics?.some(t => t.topicId === topicId))?.stepTitle || "";
        
        console.log(`[Engine] Discovery Pipeline: Searching YouTube for topic=${topic.topicTitle} | Step="${stepTitle}"`);
        
        const ytResults = await searchYouTubeOptimized(
          topic.topicTitle || topicId, 
          path.category, 
          roadmapTitle, 
          topicId, 
          stepTitle
        );
        
        console.log(`[Engine] YouTube Search returned ${ytResults.length} candidates for style=${path.category}`);
        
        // BRIDGE FIX: Allow mock videos to be reused across topics to prevent empty results during dev
        content = ytResults.find(v => !usedVideoIds.has(v.videoId) || v.isMock);
        
        if (content) {
          // Absolute ID Hunter: Prioritize explicit videoId field
          let actualId = content.videoId || content.id || content.videoId;
          
          if (!actualId && content.contentId && content.contentId.startsWith("yt_")) {
            // Last resort: extract from string, but handle multiple underscores
            // yt_ID_Topic -> remove prefix, then find the last underscore that isn't part of the ID
            // Since we now save videoId, this is just for legacy safety
            const stringId = content.contentId.substring(3);
            const topicSuffix = `_${topicId}`;
            actualId = stringId.split(topicSuffix)[0];
          }
          
          if (!actualId) actualId = "unknown";

          content = {
            id: actualId,
            contentId: content.contentId || `yt_${actualId}_${topicId}`,
            contentType: path.category,
            contentLink: `https://www.youtube.com/watch?v=${actualId}`,
            title: content.title,
            topicId,
            rankingScore: 100,
            metadata: { 
              channel: content.channelTitle || content.metadata?.channel || "",
              thumbnail: content.metadata?.thumbnail || content.metadata?.thumbnails?.high?.url
            },
            isMock: content.isMock || false
          };
        }
      }

      if (content) {
        const vidId = content.contentLink.split('v=')[1]?.split('&')[0];
        if (vidId) {
            usedVideoIds.add(vidId);
            console.log(`[Engine] ✅ Linked Unique Content: [${path.category}] ${content.title}`);
        }

        results.push({
          ...content,
          pathType: path.type,
          pathLabel: path.label,
          pathDesc: path.desc
        });
      } else {
        console.warn(`[Engine] ⚠️ Discovery Hole: Could not find unique content for ${path.category}`);
      }

    } catch (err) {
      console.error(`Path fetch failed for ${path.category}:`, err);
    }
  }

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

  if (isCompActive && results.length > 1) {
      console.log(`[Engine] 🏎️ Competitive Mode Active (Loop dominant): Re-ordering recommendations by duration.`);
      results.sort((a, b) => {
          const durA = a.durationSeconds || 9999;
          const durB = b.durationSeconds || 9999;
          return durA - durB;
      });
  }

  return results;
};

const processTopicResult = async ({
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
  pausesCount,
  weights = null,
  globalStats = {},
}) => {
  try {
    let progress = await UserTopicProgress.findOne({
      userId,
      roadmapId,
      stepId,
      topicId,
    });

    if (!progress) {
      console.warn(`[Engine] ⚠️ PROGRESS_NOT_FOUND. Creating dynamically for Topic: ${topicId}`);
      progress = await UserTopicProgress.create({
          userId,
          roadmapId,
          stepId,
          topicId,
          status: "IN_PROGRESS",
          lastAttemptResult: "NONE"
      });
    }

    const interaction = await UserContentInteraction.findOne({
      interactionId,
    });

    if (!interaction) {
      console.error(`[Engine] ❌ INTERACTION_NOT_FOUND | Provided ID: "${interactionId}"`);
      throw createEngineError(
        "INTERACTION_NOT_FOUND",
        404,
        `Interaction not found: ${interactionId}`
      );
    }

    if (
      interaction.userId !== userId ||
      interaction.roadmapId !== roadmapId ||
      interaction.stepId !== stepId ||
      interaction.topicId !== topicId
    ) {
      throw createEngineError(
        "INTERACTION_SCOPE_MISMATCH",
        400,
        "interactionId does not belong to the provided user/topic context"
      );
    }

    const prevUserStats = await getUserStats(userId, roadmapId);
    const newUserStats = await getUserStats(userId, roadmapId);

    // Normalize weights (Support both descriptive names and B1-B5 technical labels from simulation)
    // If weights are missing (regular dashboard interactions), fetch from Global Config
    let resolvedWeights = weights;
    if (!resolvedWeights) {
      const { getActiveWeights } = require("../utils/reward.util");
      resolvedWeights = await getActiveWeights();
      console.log("[Engine] No weights provided. Fetched Global Config from DB.");
    }

    // 2. Compute Weighted Reward (R_t) using resolved weights
    const { reward, components } = await computeStepReward({
      ...interaction.toObject(),
      contentId: interaction.contentId || "manual_eval",
      prevState: prevUserStats,
      newState: newUserStats,
      action: interaction.contentType,
    }, resolvedWeights);


    if (result === "PASSED" && interaction.contentId && !interaction.contentId.includes("yt_")) {
      // Logic for auditing physical content, but we'll skip the error to unblock manual updates
      console.log(`[Engine] Manual completion for topic: ${topicId}`);
    }

    interaction.result = result;
    if (quizScore !== undefined) interaction.quizScore = quizScore;
    if (durationSeconds !== undefined) interaction.durationSeconds = durationSeconds;
    if (completionPercent !== undefined) interaction.completionPercent = completionPercent;
    if (hintsUsed !== undefined) interaction.hintsUsed = hintsUsed;
    if (pausesCount !== undefined) interaction.pausesCount = pausesCount;

    const mWeight = resolvedWeights?.masteryWeight ?? resolvedWeights?.B1 ?? 0.4;
    const cWeight = resolvedWeights?.confusionWeight ?? resolvedWeights?.B2 ?? 0.3;
    const sWeight = resolvedWeights?.strategyWeight ?? resolvedWeights?.B3 ?? 0.15;
    const dWeight = resolvedWeights?.difficultyWeight ?? resolvedWeights?.B4 ?? 0.1;
    
    const isMasteryFirst = mWeight >= 0.75;
    const isClarityFirst = cWeight >= 0.60;
    const isDifficultyFirst = dWeight >= 0.60;

    console.log(`[Engine] Analyzing Result: ${result} | Mastery Weight: ${mWeight.toFixed(2)} | Mastery-First: ${isMasteryFirst}`);

    if (result === "PASSED") {

      // 🏆 MASTERY GATING: If mastery weight is high, require multi-style verification
      let completionRequired = true;
      
      if (isMasteryFirst) {
        const successes = await UserContentInteraction.find({
          userId, topicId, result: "PASSED"
        }).select("contentType").lean();
        
        const uniqueStyles = new Set(successes.map(s => s.contentType));
        console.log(`[Engine] Mastery Check: Topic ${topicId} | Successes found: ${successes.length} | Unique Styles: ${uniqueStyles.size}`);
        
        if (uniqueStyles.size < 2) {
          completionRequired = false;
          console.log(`[Engine] Mastery Gating: Topic ${topicId} requires one more style for completion.`);
        }
      }

      // 🚀 BOREDOM GUARD: If Difficulty alignment weight is high and they skimmed, force strengthening (Pivot)
      if (isDifficultyFirst && durationSeconds < 45) {
        completionRequired = false;
        console.log(`[Engine] Difficulty Alignment Guard: Skim detected in Boredom Zone (<45s). Forcing strengthening.`);
        progress.adaptiveStrategyReason = "Finding your optimal challenge: let's try a deeper style";
      }


      if (completionRequired) {
        progress.status = "COMPLETED";
        progress.lastAttemptResult = "PASSED";
        progress.adaptiveStrategyReason = null;
        progress.effectiveContentId = interaction.contentId;
        
        // 🏆 RECOVERY: Clear from confusion list once mastered, mark as clarity
        const User = require("../../models/User");
        await User.findOneAndUpdate({ userId }, {
          $pull: { confusionTopics: topicId },
          $addToSet: { clarityTopics: topicId },
          $inc: { confusionLevel: -1 }
        });
        // 🏆 CLEAR THE SLATE: If topic is completed, reset confusion level to zero and move to clarity
        if (progress.status === "COMPLETED") {
            console.log(`[Engine] Topic ${topicId} Completed. Resetting confusion level to 0.`);
            await User.updateOne(
                { userId },
                { 
                    $set: { confusionLevel: 0 },
                    $pull: { confusionTopics: topicId },
                    $addToSet: { clarityTopics: topicId }
                }
            );
        } else {
            await User.updateOne({ userId, confusionLevel: { $lt: 0 } }, { $set: { confusionLevel: 0 } });
        }
        
        progress.activeRecommendations = []; // Clear current focus
      } else {
        // 📉 STRENGTHENING: Not enough styles for mastery yet
        progress.status = "IN_PROGRESS";
        progress.lastAttemptResult = "STRENGTHENING";
        progress.adaptiveStrategyReason = "Developing multi-style technical depth";
      }

    } else {
      progress.status = "IN_PROGRESS";
      progress.lastAttemptResult = "FAILED";
      
      const User = require("../../models/User");
      await User.updateOne(
        { userId },
        { 
          $addToSet: { confusionTopics: topicId },
          $pull: { clarityTopics: topicId },
          $inc: { confusionLevel: 1 }
        }
      );
    }

    await RewardLog.create({
      userId,
      roadmapId,
      stepId,
      topicId,
      contentType: interaction.contentType,
      modelUsed: interaction.modelUsed || "UNKNOWN",
      rankingScore: typeof interaction.rankingScore === "number" ? interaction.rankingScore : null,
      reward,
      masteryContribution: components.masteryContribution,
      confusionContribution: components.confusionContribution,
      strategyContribution: components.strategyContribution,
      alignmentContribution: components.difficultyContribution,
      completionContribution: components.loopContribution,
      activeWeights: components.activeWeights,
      rawDeltas: components.rawDeltas,
      masteryScore: newUserStats.masteryScore,
      confusionLevel: newUserStats.confusionLevel || 0,
      overallSuccessRate: newUserStats.overallSuccessRate,
      totalAttempts: newUserStats.totalAttempts,
      recentFailures: newUserStats.recentFailures,
      durationSeconds: interaction.durationSeconds ?? 0,
      result,
    });

    // 🏆 STEP 1: LOCK THE RESULT
    // Only set COMPLETED if specialized logic (Mastery Gating, Boredom Guard) didn't mark it for STRENGTHENING
    if (progress.lastAttemptResult !== "STRENGTHENING") {
        progress.lastAttemptResult = result;
        if (result === "PASSED" && progress.status !== "COMPLETED") {
            progress.status = "COMPLETED";
            progress.completionPercent = 100;
        }
    }

    // 🔥 ATOMIC PROGRESS SAVE (Prior to recommendation generation)
    await UserTopicProgress.updateOne(
        { _id: progress._id },
        { 
          $set: { 
            status: progress.status,
            lastAttemptResult: progress.lastAttemptResult,
            completionPercent: progress.completionPercent
          } 
        }
    );

    // 🏆 STEP 2: GENERATE NEXT STEPS
    const nextRecommendations = await generateRecommendations({
      userId,
      roadmapId,
      topicId,
      currentAttemptResult: result === "PASSED" ? progress.lastAttemptResult : result, // Use STRENGTHENING if set
      lastAttemptStyle: interaction.contentType, 
      weights: resolvedWeights,
      pivotReasonContext: progress.adaptiveStrategyReason
    });
    const topRec = nextRecommendations[0];
    if (topRec) {
      console.log(`[Engine] 🎯 Strategic Target Locked: ${topRec.contentId} (${topRec.contentType})`);
      progress.effectiveContentId = topRec.contentId;
      if (progress.lastAttemptResult === "FAILED" || progress.lastAttemptResult === "STRENGTHENING") {
          progress.adaptiveStrategyReason = topRec.pathLabel || "Style pivot to resolve confusion";
      }
    }

    progress.activeRecommendations = nextRecommendations;
    
    // 🛡️ ATOMIC UPDATE: Bypass versioning to prevent race conditions with Roadmap Controller
    await UserTopicProgress.updateOne(
      { _id: progress._id },
      { 
        $set: { 
          status: progress.status,
          lastAttemptResult: progress.lastAttemptResult,
          effectiveContentId: progress.effectiveContentId,
          adaptiveStrategyReason: progress.adaptiveStrategyReason,
          activeRecommendations: progress.activeRecommendations
        } 
      }
    );

    return {
      topicId,
      status: progress.status,
      result,
      reward,
      rewardComponents: components,
      nextRecommendations,
      effectiveContentId: progress.effectiveContentId // 🛡️ NEW: Return for instant UI sync
    };
  } catch (err) {
    console.error("Engine processing failed:", err);
    throw err;
  }
};

module.exports = {
  processTopicResult,
  generateRecommendations,
};
