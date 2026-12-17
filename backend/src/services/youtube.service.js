const mongoose = require("mongoose");
const { google } = require("googleapis");
const Content = require("../../models/Content");
const Topic = require("../../models/Topic");
const { getSearchKeyword } = require("../utils/keywordMapper.util");
const { getMockVideos } = require("./mockContent.service");
const { callLLM } = require("./ai.service");

const { runReActAgent } = require("./agentRunner.service");
const { searchYouTubeCandidates, fetchYouTubeTranscript } = require("./agentTools.service");

const isDbConnected = () => mongoose.connection && mongoose.connection.readyState === 1;

/**
 * Agentic ReAct YouTube curator: iteratively searches YouTube, optionally inspects
 * video transcripts, and selects the best genre-matched video.
 */
const curateVideoAgentically = async ({
  topicTitle,
  contentCategory,
  roadmapTitle = "",
  topicId = "",
  stepTitle = "",
  excludeIds = [],
  options = {},
}) => {
  const { skipTracing = false, roadmapId = "" } = options;
  const keyword = getSearchKeyword(topicId, topicTitle);
  const candidatePool = new Map();

  const tools = [
    {
      name: "search_youtube_videos",
      description:
        "Search public YouTube videos for a query, returning videoId, title, channelTitle, durationSeconds, and description.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Targeted YouTube search query" },
        },
        required: ["query"],
      },
    },
    {
      name: "inspect_video_transcript",
      description:
        "Fetch a snippet of a YouTube video's spoken transcript (or title/author metadata) to verify technical relevance.",
      parameters: {
        type: "object",
        properties: {
          videoId: { type: "string", description: "11-char YouTube video ID" },
        },
        required: ["videoId"],
      },
    },
  ];

  const toolHandlers = {
    search_youtube_videos: async ({ query }) => {
      const found = await searchYouTubeCandidates({
        query: query || topicTitle,
        excludeIds,
        maxResults: 6,
      });
      for (const c of found) {
        if (c.videoId) candidatePool.set(c.videoId, c);
      }
      return { count: found.length, candidates: found };
    },
    inspect_video_transcript: async ({ videoId }) => {
      return await fetchYouTubeTranscript(videoId, 1200);
    },
  };

  const systemPrompt = `You are an Agentic Educational YouTube Curator.
Your goal is to find ONE active, public YouTube video matching:
- Roadmap: "${roadmapTitle}"
- Step: "${stepTitle}"
- Topic: "${topicTitle}"
- Required Style/Genre: "${contentCategory}" (${
    contentCategory === "conceptual"
      ? "core principles, why it works, and conceptual explanation"
      : contentCategory === "hands_on"
      ? "step-by-step practical demonstration, walkthrough, or hands-on tutorial"
      : "visual demonstration, clear overview, or illustrated walkthrough"
  })

Domain rule: Strictly match the topic's real domain (cooking, art, music, science, or software). NEVER inject software/tech jargon like "architecture", "API", or "coding" into non-tech topics.

Instructions:
1. Call search_youtube_videos with a sharp domain-anchored query. If results are empty or off-topic, refine your query and search again.
2. Optionally call inspect_video_transcript on a top candidate if the title is ambiguous.
3. Return strictly valid JSON: { "selectedVideoId": "<id from search results>", "reason": "<short justification>" }`;

  const userPrompt = `Find the best ${contentCategory} YouTube video for "${topicTitle}" in "${roadmapTitle}".`;

  const agentResult = await runReActAgent({
    systemPrompt,
    userPrompt,
    tools,
    toolHandlers,
    maxIterations: 4,
    temperature: 0.1,
    asJson: true,
    traceContext: {
      agentType: "curator",
      feature: "agentic_youtube_curator",
      sessionId: roadmapId ? `curator_${roadmapId}` : undefined,
      skipTracing,
    },
  });

  const chosenId = agentResult?.data?.selectedVideoId;
  const selected =
    (chosenId && candidatePool.get(chosenId)) || Array.from(candidatePool.values())[0];

  if (!selected) {
    throw new Error("Agentic curator found no candidates");
  }

  return {
    id: selected.videoId,
    videoId: selected.videoId,
    contentId: `yt_${selected.videoId}_${keyword.replace(/\s+/g, "_")}_${contentCategory}`,
    topicId,
    roadmapId: "",
    searchKeyword: keyword,
    title: selected.title,
    contentLink: `https://www.youtube.com/watch?v=${selected.videoId}`,
    contentType: contentCategory,
    contentCategory,
    durationSeconds: selected.durationSeconds || 300,
    rankingScore: 100,
    metadata: {
      viewCount: selected.viewCount || 0,
      likeCount: selected.likeCount || 0,
      channel: selected.channelTitle || "",
      thumbnail: selected.thumbnail || "",
      curatorReason: agentResult?.data?.reason || "",
      agentIterations: agentResult?.meta?.iterations || 1,
    },
    isMock: false,
  };
};

// YouTube API initialization
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const youtube = google.youtube({
  version: "v3",
  auth: YOUTUBE_API_KEY,
});

/**
 * YouTube Optimized Search Pipeline (Hybrid Gatekeeper Mode)
 * implements Cache-Aside Pattern & Keyword Normalization.
 */
const searchYouTubeOptimized = async (
  topicTitle,
  contentCategory,
  roadmapTitle = "",
  topicId = "",
  stepTitle = "",
  excludeIds = [],
  options = {}
) => {
  const USE_REAL_API = process.env.USE_REAL_API === 'true';
  const keyword = getSearchKeyword(topicId, topicTitle);
  const { skipDbCache = false, skipTracing = false } = options;
  
  const excludeSet = new Set(excludeIds);
  
  console.log(`[Curator Gateway] 🛡️ Incoming: topic="${topicTitle}" in Step="${stepTitle}" of Roadmap="${roadmapTitle}"`);

  // --- 1. MOCK (SMART DISCOVERY) MODE TOGGLE ---
  if (!USE_REAL_API) {
      console.log(`[Curator Gateway] 🧪 Mock Discovery Mode. Generating candidates...`);
      return await getMockVideos(topicTitle, contentCategory);
  }

  // --- 1B. AGENTIC REACT CURATOR (Primary when enabled) ---
  if (process.env.USE_AGENTIC_CURATOR !== "false") {
    try {
      const { skipDbCache = false } = options;
      if (!skipDbCache && isDbConnected()) {
        const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
        const staleDate = new Date(Date.now() - THIRTY_DAYS);
        const cachedResults = await Content.find({
          searchKeyword: keyword,
          createdAt: { $gt: staleDate },
        })
          .sort({ rankingScore: -1 })
          .lean();
        const categoryMatch = cachedResults.filter(
          (v) =>
            (v.contentCategory === contentCategory || v.contentType === contentCategory) &&
            !excludeSet.has(v.videoId)
        );
        if (categoryMatch.length > 0) {
          console.log(`[Curator Gateway] ♻️ CACHE HIT for verified content on "${keyword}"`);
          return categoryMatch.slice(0, 3);
        }
      }

      const curated = await curateVideoAgentically({
        topicTitle,
        contentCategory,
        roadmapTitle,
        topicId,
        stepTitle,
        excludeIds,
        options,
      });

      if (!skipDbCache && isDbConnected()) {
        await Content.updateOne(
          { contentId: curated.contentId },
          { $set: curated },
          { upsert: true }
        );
      }
      return [curated];
    } catch (agentErr) {
      console.warn(`[Curator Gateway] ⚠️ Agentic curator fell back to pipeline:`, agentErr.message);
    }
  }

  try {
    // --- 2. CACHE-ASIDE: Check Database ---
    if (!skipDbCache && isDbConnected()) {
      const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
      const staleDate = new Date(Date.now() - THIRTY_DAYS);

      const cachedResults = await Content.find({ 
          searchKeyword: keyword,
          createdAt: { $gt: staleDate }
      }).sort({ rankingScore: -1 }).lean();

      if (cachedResults.length > 0) {
          const categoryMatch = cachedResults.filter(v => v.contentCategory === contentCategory || v.contentType === contentCategory);
          if (categoryMatch.length > 0) {
              console.log(`[Curator Gateway] ♻️ CACHE HIT for verified content on "${keyword}"`);
              return categoryMatch.slice(0, 3);
          }
      }
    }

    console.log(`[Curator Gateway] 🔍 CACHE MISS. Launching AI Curator for "${topicTitle}"...`);

    let searchClustersRaw = [topicTitle];
    try {
        const styleGuidance =
          contentCategory === "conceptual"
            ? "core principles, why it works, and fundamental concepts (strictly within the topic's own domain)"
            : contentCategory === "hands_on"
            ? "step-by-step practical demonstration, tutorial, or hands-on guide"
            : "visual demonstration, clear overview, or walkthrough";

        const queryPrompt = `You are an educational search expert. Find the best YouTube video for a learner.
        Roadmap: ${roadmapTitle}
        Step: ${stepTitle}
        Sub-Topic: ${topicTitle}
        Style Needed: ${contentCategory} (Focus on: ${styleGuidance})
        Domain Rule: Strictly use natural vocabulary from "${roadmapTitle}". Do NOT add software or engineering jargon like "architecture" or "models" to non-tech subjects.

        Task: Return exactly 3 optimized YouTube search queries.
        Format: Output strictly as a valid JSON object ONLY:
        {"queries": ["query 1", "query 2", "query 3"]}`;

        searchClustersRaw = await callLLM({
            systemPrompt: "Search Query Generator",
            userPrompt: queryPrompt,
            temperature: 0.3,
            asJson: true,
            traceContext: {
                agentType: "curator",
                feature: "curator_query_gen",
                sessionId: options.roadmapId ? `curator_${options.roadmapId}` : undefined,
                skipTracing,
            },
        });
    } catch (clusterError) {
        console.warn(`[Curator Gateway] ⚠️ AI Query Generator failed (Rate Limit?). Using Topic Title direct search.`, clusterError.message);
        searchClustersRaw = [topicTitle];
    }

    // Robust extraction: Handle both raw arrays and nested objects (e.g. {"queries": [...]})
    let queries = [];
    if (Array.isArray(searchClustersRaw)) {
        queries = searchClustersRaw;
    } else if (searchClustersRaw && typeof searchClustersRaw === 'object') {
        const potentialArray = searchClustersRaw.queries || searchClustersRaw.search_queries || searchClustersRaw.search_queries || Object.values(searchClustersRaw).find(v => Array.isArray(v));
        queries = Array.isArray(potentialArray) ? potentialArray : [topicTitle];
    } else {
        queries = [topicTitle];
    }

    console.log(`[Curator Gateway] 🔎 Cluster Search: ${JSON.stringify(queries)}`);

    // --- 4. BREADTH FETCH (Official API) ---
    let allCandidates = [];
    for (const q of queries.slice(0, 2)) { // Limit to 2 queries to conserve quota
        const results = await executeSearch(q);
        allCandidates.push(...results);
    }

    if (allCandidates.length === 0) {
        return await generateEmergencyFallback(topicTitle, contentCategory, roadmapTitle);
    }

    // Deduplicate candidates by their flat string ID
    let uniqueCandidates = Array.from(new Map(allCandidates.map(v => [v.id, v])).values());

    // --- UNIQUENESS FILTER: Remove videos already used in other content types for this topic ---
    if (excludeSet.size > 0) {
        const preFilterCount = uniqueCandidates.length;
        uniqueCandidates = uniqueCandidates.filter(v => !excludeSet.has(v.id));
        console.log(`[Curator Gateway] 🛡️ Uniqueness Guard: Filtered out ${preFilterCount - uniqueCandidates.length} already assigned videos.`);
    }

    // --- 5. BATCH VERIFICATION (The "Gold Standard" status check)
    // We check the live status and privacy of all candidates in one cheap call (1 unit for up to 50 videos)
    const activeVideoIds = uniqueCandidates.map(v => v.id).join(",");
    let verifiedCandidates = [];
    
    try {
        const batchDetails = await youtube.videos.list({
            part: "snippet,contentDetails,statistics,status",
            id: activeVideoIds,
            key: YOUTUBE_API_KEY,
        });

        verifiedCandidates = (batchDetails.data.items || []).filter(v => 
            v.status.privacyStatus === 'public' && v.status.uploadStatus === 'processed'
        );
        
        console.log(`[Curator Gateway] ✅ Batch Verified ${verifiedCandidates.length}/${uniqueCandidates.length} videos as Public/Live.`);
    } catch (e) {
        console.warn(`[Curator Gateway] ⚠️ Batch verification failed, falling back to raw candidates:`, e.message);
        verifiedCandidates = uniqueCandidates; // Partial fallback
    }

    if (verifiedCandidates.length === 0) {
        return await generateEmergencyFallback(topicTitle, contentCategory, roadmapTitle);
    }

    // --- 6. THE AUDITOR: Filter and Rank using AI ---
    let auditorErrorMsg = null;
    try {
        const auditorPrompt = `You are an Educational Content Curator. Review these ACTIVE YouTube videos and pick the ONE that best matches the topic, domain, and style.
        
        GOAL TOPIC: "${topicTitle}" (Context: ${stepTitle} in ${roadmapTitle})
        REQUIRED STYLE: ${contentCategory}
        
        CANDIDATES:
        ${verifiedCandidates.slice(0, 10).map((v, i) => `[${i}] Title: "${v.snippet.title}" Description: "${v.snippet.description.slice(0, 100)}..." Channel: "${v.snippet.channelTitle}"`).join("\n")}
        
        Identify the index of the best match. It MUST be accurate for the topic's real domain and specifically about the sub-topic. JSON format REQUIRED.
        If NONE match well, return {"index": -1}.
        Otherwise return {"index": index, "reason": "why this matches"}`;

        const auditResult = await callLLM({
            systemPrompt: "Technical Auditor (JSON format)",
            userPrompt: auditorPrompt,
            temperature: 0.1,
            asJson: true,
            traceContext: {
                agentType: "curator",
                feature: "curator_auditor",
                sessionId: options.roadmapId ? `curator_${options.roadmapId}` : undefined,
                skipTracing,
            },
        });

        if (auditResult && auditResult.index >= 0 && verifiedCandidates[auditResult.index]) {
            selectedVideo = verifiedCandidates[auditResult.index];
            console.log(`[Curator Gateway] ✅ AI Verified Match: "${selectedVideo.snippet.title}" (Reason: ${auditResult.reason})`);
        } else {
            console.warn(`[Curator Gateway] ⚠️ Auditor suggested no match. Picking top result.`);
            selectedVideo = verifiedCandidates[0];
        }
    } catch (auditError) {
        auditorErrorMsg = auditError.message;
        console.warn(`[Curator Gateway] ⚠️ AI Auditor failed (Rate Limit?). Using top search result instead:`, auditorErrorMsg);
        selectedVideo = verifiedCandidates[0];
    }

    if (!selectedVideo) selectedVideo = verifiedCandidates[0];

    if ((auditorErrorMsg || !selectedVideo) && !skipDbCache && isDbConnected()) {
      
      // PERSIST FALLBACK: Save this result so we don't repeat this search on every refresh!
      try {
        const Content = require("../../models/Content");
        const actualId = (typeof selectedVideo.id === 'string') ? selectedVideo.id : (selectedVideo.id?.videoId || selectedVideo.id || "unknown");
        const _ct = contentCategory || "visual";
        const contentId = `yt_${actualId}_${keyword.replace(/\s+/g, '_')}_${_ct}`;

        await Content.findOneAndUpdate(
          { contentId },
          {
            contentId,
            videoId: actualId,
            topicId,
            title: selectedVideo.snippet?.title || selectedVideo.title,
            contentLink: `https://www.youtube.com/watch?v=${actualId}`,
            contentType: _ct,
            contentCategory: _ct,
            metadata: { 
              channel: selectedVideo.snippet?.channelTitle || "",
              thumbnails: selectedVideo.snippet?.thumbnails || {}
            },
            rankingScore: 80,
            isMock: false,
            createdAt: new Date()
          },
          { upsert: true, new: true }
        );
        console.log(`[Curator Gateway] 💾 Fallback content persisted to DB: ${contentId}`);
      } catch (saveErr) {
        console.error(`[Curator Gateway] ❌ Failed to persist fallback:`, saveErr.message);
      }
    }

    // --- 7. PERSISTENCE ---
    const durationSeconds = selectedVideo.contentDetails?.duration
      ? parseISODurationToSeconds(selectedVideo.contentDetails.duration)
      : (selectedVideo.durationSeconds || 300);

    // Robust ID extraction as a final safety net
    const actualId = (typeof selectedVideo.id === 'string') ? selectedVideo.id : (selectedVideo.id?.videoId || selectedVideo.id || "unknown");

    const verifiedContent = {
        id: actualId,
        videoId: actualId,
        contentId: `yt_${actualId}_${keyword.replace(/\s+/g, '_')}_${contentCategory}`,
        topicId,
        roadmapId: "", 
        searchKeyword: keyword,
        title: selectedVideo.snippet.title,
        contentLink: `https://www.youtube.com/watch?v=${actualId}`,
        contentType: contentCategory,
        contentCategory: contentCategory,
        durationSeconds,
        rankingScore: 100,
        metadata: { 
            viewCount: Number(selectedVideo.statistics?.viewCount || 0), 
            likeCount: Number(selectedVideo.statistics?.likeCount || 0),
            channel: selectedVideo.snippet.channelTitle,
            thumbnail: selectedVideo.snippet.thumbnails?.high?.url || selectedVideo.snippet.thumbnails?.default?.url
        },
        isMock: false
    };

    if (!skipDbCache && isDbConnected()) {
      await Content.updateOne(
          { contentId: verifiedContent.contentId },
          { $set: verifiedContent },
          { upsert: true }
      );
    }

    return [verifiedContent];

  } catch (error) {
    console.error("[Curator Gateway] ❌ Error:", error.message);
    return await generateEmergencyFallback(topicTitle, contentCategory, roadmapTitle);
  }
};

// --- HELPER FUNCTIONS ---

const axios = require("axios");

const buildYouTubeQuery = (topic, category, context) => {
  let query = `"${topic}"`;
  const suffixes = {
    "hands-on": `"code along" "project tutorial" implementation lab`,
    "hands_on": `"code along" "project tutorial" implementation lab`,
    "conceptual": `"how it works" architecture theory fundamentals`,
    "visual": `animation "motion graphics" illustration overview`,
    "default": "complete guide tutorial"
  };
  const suffix = suffixes[category] || suffixes["default"];
  return `${context} ${query} ${suffix} -shorts -vlog`;
};

const executeSearch = async (query) => {
  const SERPER_API_KEY = process.env.SERPER_API_KEY;
  const USE_REAL_API = process.env.USE_REAL_API === 'true';

  if (SERPER_API_KEY && USE_REAL_API) {
    try {
      console.log(`[Curator Gateway] 🚀 Bypassing YouTube Quota via Serper (Videos API) for: "${query}"`);
      const response = await axios.post(
        "https://google.serper.dev/videos",
        { q: query, num: 10 },
        {
          headers: {
            "X-API-KEY": SERPER_API_KEY,
            "Content-Type": "application/json",
          },
        }
      );

      // Normalize Serper 'videos' results to match YouTube snippet format
      const serperResults = response.data.videos || [];
      return serperResults.map(v => {
        // Extract video ID from URL
        let videoId = "";
        try {
            const url = new URL(v.link);
            if (url.hostname.includes("youtube.com")) {
                videoId = url.searchParams.get("v");
            } else if (url.hostname.includes("youtu.be")) {
                videoId = url.pathname.slice(1);
            }
        } catch (e) {
            videoId = v.link.split("v=")[1]?.split("&")[0] || v.link.split("/").pop();
        }

        // Parse duration (Serper usually gives "MM:SS" or "H:MM:SS")
        let totalSeconds = 0;
        if (v.duration) {
            const parts = v.duration.split(':').map(Number);
            if (parts.length === 2) totalSeconds = parts[0] * 60 + parts[1];
            else if (parts.length === 3) totalSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
        }

        return {
          id: videoId,
          snippet: {
            title: v.title,
            description: v.snippet || "",
            channelTitle: v.source || "YouTube Creator",
            thumbnails: { default: { url: v.imageUrl } }
          },
          durationSeconds: totalSeconds,
          duration: v.duration,
          publishedAt: v.date
        };
      })
      .filter(item => item.id && item.durationSeconds > 0 && item.durationSeconds <= 1800); // FILTER: Max 30 mins
    } catch (err) {
      console.warn(`[Curator Gateway] ⚠️ Serper Video Search failed, falling back to Official API:`, err.message);
    }
  }

  // Final Fallback: Official YouTube Data API (100 units/call)
  console.log(`[Curator Gateway] 💸 QUOTA CHARGE: Official API Fallback for: "${query}"`);
  const res = await youtube.search.list({
    part: "snippet",
    q: query,
    maxResults: 10,
    type: "video",
    key: YOUTUBE_API_KEY,
  });

  // Normalize Official YouTube search results to our flat ID format
  return (res.data.items || []).map(item => ({
    id: item.id.videoId,
    snippet: item.snippet
  }));
};

async function callWithRetry(label, fn, retries = 3) {
    for (let i = 0; i < retries; i++) {
        try { return await fn(); }
        catch (e) {
            if (i === retries - 1) throw e;
            await new Promise(r => setTimeout(r, 1000 * (i + 1)));
        }
    }
}

const classifyVideo = (v) => {
    const t = (v.title + v.description).toLowerCase();
    if (t.includes("project") || t.includes("build") || t.includes("implementation")) return "hands_on";
    if (t.includes("explained") || t.includes("theory") || t.includes("concept")) return "conceptual";
    return "visual";
};

const filterVideos = (videos, context) => {
    return videos.filter(v => {
        const title = v.title.toLowerCase();
        if (title.includes("vlog") || title.includes("reaction") || title.includes("shorts")) return false;
        return true;
    });
};

const calculateRankingScores = (videos, topic, context) => {
    return videos.map(v => {
        let score = 50;
        const text = (v.title + v.description).toLowerCase();
        if (text.includes(topic.toLowerCase())) score += 30;
        if (context && text.includes(context.toLowerCase())) score += 20;
        if (v.viewCount > 100000) score += 10;
        return { ...v, rankingScore: score };
    }).sort((a,b) => b.rankingScore - a.rankingScore);
};

const generateEmergencyFallback = async (topicTitle, contentCategory, roadmapTitle) => {
    // Grounding Pool from mockContent for more variety
    const emergencyBank = [
        { id: "ad79nYk2kEg", title: `Visualizing ${topicTitle}`, cat: "visual", channel: "Google Cloud" },
        { id: "7S_tz1z_5bA", title: `Conceptual Deep Dive: ${topicTitle}`, cat: "conceptual", channel: "Continuous Delivery" },
        { id: "SccSCuHhbc0", title: `${topicTitle} Implementation Lab`, cat: "hands_on", channel: "Houssein Hellat" },
        { id: "aircAruvnKk", title: `${topicTitle} Explained with Animations`, cat: "visual", channel: "3Blue1Brown" },
        { id: "H6u0VBq_uMo", title: `${topicTitle} in 100 Seconds`, cat: "conceptual", channel: "Fireship" },
        { id: "R1v_I28fG2I", title: `Building ${topicTitle}: Step-by-Step`, cat: "hands_on", channel: "Traversy Media" }
    ];
    
    // Try to find a style match, then pick one that feels varied
    const candidates = emergencyBank.filter(v => v.cat === contentCategory);
    const matched = candidates.length > 0 
        ? candidates[Math.floor(Math.random() * candidates.length)] 
        : emergencyBank[0];

    return [{
        videoId: matched.id,
        title: matched.title,
        channelTitle: matched.channel || "TwinMind AI Academy",
        contentCategory: matched.cat,
        contentType: matched.cat,
        durationSeconds: 300,
        rankingScore: 80,
        contentLink: `https://www.youtube.com/watch?v=${matched.id}`,
        isMock: true
    }];
};

function parseISODurationToSeconds(duration) {
    const match = duration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
    const hours = parseInt(match[1]) || 0;
    const minutes = parseInt(match[2]) || 0;
    const seconds = parseInt(match[3]) || 0;
    return hours * 3600 + minutes * 60 + seconds;
}

module.exports = { searchYouTubeOptimized, curateVideoAgentically };
