const mongoose = require("mongoose");
const axios = require("axios");
const { google } = require("googleapis");
const { YoutubeTranscript } = require("youtube-transcript");

const Roadmap = require("../../models/Roadmap");
const RoadmapStep = require("../../models/RoadmapStep");
const Topic = require("../../models/Topic");
const Content = require("../../models/Content");
const UserTopicProgress = require("../../models/UserTopicProgress");
const { getUserStats } = require("../utils/userStats.util");

const isDbConnected = () => mongoose.connection && mongoose.connection.readyState === 1;

const transcriptCache = new Map();

/**
 * Derive beginner / intermediate / advanced proportionally for any dynamic step count (e.g. 3..8).
 */
const deriveStepLevel = (stepOrder, totalSteps = 6) => {
  const order = Math.max(Number(stepOrder) || 1, 1);
  const total = Math.max(Number(totalSteps) || 6, 1);
  if (total === 1 || order === 1) return "beginner";
  if (order >= total) return "advanced";
  const ratio = order / total;
  if (ratio <= 0.34) return "beginner";
  if (ratio <= 0.67) return "intermediate";
  return "advanced";
};

const extractVideoIdFromUrl = (urlOrId) => {
  if (!urlOrId) return null;
  const raw = String(urlOrId).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes("youtube.com")) return parsed.searchParams.get("v");
    if (parsed.hostname.includes("youtu.be")) return parsed.pathname.slice(1);
  } catch (_) {
    const match = raw.match(/(?:v=|\/)([A-Za-z0-9_-]{11})(?:[&?#]|$)/);
    if (match) return match[1];
  }
  return null;
};

/**
 * Fetch YouTube transcript with in-memory cache and oEmbed metadata fallback
 * when captions are disabled on the video.
 */
const fetchYouTubeTranscript = async (videoId, maxChars = 4500) => {
  const cleanId = extractVideoIdFromUrl(videoId) || String(videoId || "").trim();
  if (!cleanId) {
    return {
      videoId: null,
      transcriptAvailable: false,
      transcript: "",
      fallbackMetadata: null,
      error: "No videoId provided",
    };
  }

  if (transcriptCache.has(cleanId)) {
    const cached = transcriptCache.get(cleanId);
    return {
      ...cached,
      transcript: cached.transcript.slice(0, maxChars),
    };
  }

  let transcriptText = "";
  let transcriptErr = null;
  try {
    let segments = [];
    try {
      segments = await YoutubeTranscript.fetchTranscript(cleanId, { lang: "en" });
    } catch (_) {
      segments = await YoutubeTranscript.fetchTranscript(cleanId);
    }
    transcriptText = Array.isArray(segments)
      ? segments.map((s) => s.text).join(" ").replace(/\s+/g, " ").trim()
      : "";
  } catch (err) {
    transcriptErr = err.message;
  }

  let oembedMeta = null;
  if (!transcriptText) {
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}&format=json`
      );
      if (res.ok) {
        const data = await res.json();
        oembedMeta = { title: data.title || "", author: data.author_name || "" };
      }
    } catch (_) {}
  }

  const record = {
    videoId: cleanId,
    transcriptAvailable: Boolean(transcriptText),
    transcript: transcriptText,
    fallbackMetadata: oembedMeta,
    error: transcriptText ? null : transcriptErr || "Transcript unavailable",
  };
  transcriptCache.set(cleanId, record);

  return {
    ...record,
    transcript: record.transcript.slice(0, maxChars),
  };
};

/**
 * Search YouTube videos via Serper Videos API (or YouTube Data API fallback)
 * and verify public/live status.
 */
const searchYouTubeCandidates = async ({ query, excludeIds = [], maxResults = 8 }) => {
  const SERPER_API_KEY = process.env.SERPER_API_KEY;
  const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
  const excludeSet = new Set(excludeIds || []);
  let rawCandidates = [];

  if (SERPER_API_KEY) {
    try {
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

      rawCandidates = (response.data?.videos || [])
        .map((v) => {
          const vid = extractVideoIdFromUrl(v.link);
          let durationSeconds = 0;
          if (v.duration) {
            const parts = String(v.duration).split(":").map(Number);
            if (parts.length === 2) durationSeconds = parts[0] * 60 + parts[1];
            else if (parts.length === 3) durationSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
          }
          return {
            videoId: vid,
            title: v.title || "",
            description: v.snippet || "",
            channelTitle: v.source || "YouTube Creator",
            durationSeconds,
            thumbnail: v.imageUrl || "",
            contentLink: vid ? `https://www.youtube.com/watch?v=${vid}` : v.link,
          };
        })
        .filter((c) => c.videoId && !excludeSet.has(c.videoId) && (c.durationSeconds === 0 || c.durationSeconds <= 1800));
    } catch (err) {
      console.warn("[AgentTools] Serper search warning:", err.message);
    }
  }

  if (rawCandidates.length === 0 && YOUTUBE_API_KEY) {
    try {
      const youtube = google.youtube({ version: "v3", auth: YOUTUBE_API_KEY });
      const res = await youtube.search.list({
        part: "snippet",
        q: query,
        maxResults: 10,
        type: "video",
        key: YOUTUBE_API_KEY,
      });
      rawCandidates = (res.data?.items || [])
        .map((item) => ({
          videoId: item.id?.videoId,
          title: item.snippet?.title || "",
          description: item.snippet?.description || "",
          channelTitle: item.snippet?.channelTitle || "",
          durationSeconds: 300,
          thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || "",
          contentLink: `https://www.youtube.com/watch?v=${item.id?.videoId}`,
        }))
        .filter((c) => c.videoId && !excludeSet.has(c.videoId));
    } catch (err) {
      console.warn("[AgentTools] YouTube API search warning:", err.message);
    }
  }

  if (rawCandidates.length === 0) return [];

  // Batch verify public/processed via YouTube videos.list if key exists
  if (YOUTUBE_API_KEY) {
    try {
      const youtube = google.youtube({ version: "v3", auth: YOUTUBE_API_KEY });
      const ids = rawCandidates.map((c) => c.videoId).slice(0, 15).join(",");
      const batch = await youtube.videos.list({
        part: "snippet,contentDetails,statistics,status",
        id: ids,
        key: YOUTUBE_API_KEY,
      });
      const verified = (batch.data?.items || [])
        .filter((v) => v.status?.privacyStatus === "public" && v.status?.uploadStatus === "processed")
        .map((v) => {
          const match = (v.contentDetails?.duration || "").match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
          const dur = match
            ? Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
            : 300;
          return {
            videoId: v.id,
            title: v.snippet?.title || "",
            description: (v.snippet?.description || "").slice(0, 220),
            channelTitle: v.snippet?.channelTitle || "",
            durationSeconds: dur,
            viewCount: Number(v.statistics?.viewCount || 0),
            likeCount: Number(v.statistics?.likeCount || 0),
            thumbnail: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.default?.url || "",
            contentLink: `https://www.youtube.com/watch?v=${v.id}`,
          };
        });
      if (verified.length > 0) return verified.slice(0, maxResults);
    } catch (err) {
      console.warn("[AgentTools] Batch verify warning:", err.message);
    }
  }

  return rawCandidates.slice(0, maxResults);
};

/**
 * Resolve roadmap step order, step level (beginner/intermediate/advanced), topic title,
 * and linked videoId from MongoDB when available.
 */
const resolveStepAndVideoContext = async ({ userId, roadmapId, topicId, contentId = null, videoId = null }) => {
  if (!isDbConnected()) {
    return {
      roadmapTitle: roadmapId || "Learning Roadmap",
      topicTitle: topicId || "Topic",
      stepOrder: 1,
      totalSteps: 6,
      stepLevel: "beginner",
      videoId: extractVideoIdFromUrl(videoId),
    };
  }

  const [roadmap, topic, progress] = await Promise.all([
    roadmapId ? Roadmap.findOne({ roadmapId }).lean() : null,
    topicId ? Topic.findOne({ topicId }).lean() : null,
    userId && roadmapId && topicId ? UserTopicProgress.findOne({ userId, roadmapId, topicId }).lean() : null,
  ]);

  let stepOrder = 1;
  let totalSteps = roadmap?.stepIds?.length || 6;
  let stepId = progress?.stepId || null;

  if (roadmap?.stepIds?.length && topicId) {
    const steps = await RoadmapStep.find({ stepId: { $in: roadmap.stepIds } })
      .sort({ stepOrder: 1 })
      .lean();
    totalSteps = steps.length || 6;
    const matchedStep = steps.find((s) => Array.isArray(s.topicIds) && s.topicIds.includes(topicId));
    if (matchedStep) {
      stepOrder = matchedStep.stepOrder || 1;
      stepId = matchedStep.stepId;
    }
  }

  let resolvedVideoId = extractVideoIdFromUrl(videoId);
  const targetContentId = contentId || progress?.effectiveContentId || progress?.activeRecommendations?.[0]?.contentId;

  if (!resolvedVideoId && targetContentId) {
    const contentDoc = await Content.findOne({ contentId: targetContentId }).lean();
    if (contentDoc) {
      resolvedVideoId = extractVideoIdFromUrl(contentDoc.videoId || contentDoc.contentLink);
    }
  }

  if (!resolvedVideoId && topicId) {
    const anyVideo = await Content.findOne({
      topicId,
      contentType: { $in: ["visual", "conceptual", "hands_on", "video"] },
    })
      .sort({ rankingScore: -1 })
      .lean();
    if (anyVideo) {
      resolvedVideoId = extractVideoIdFromUrl(anyVideo.videoId || anyVideo.contentLink);
    }
  }

  let learnerStats = { masteryScore: 0.5, confusionLevel: 0.5 };
  if (userId && roadmapId) {
    try {
      learnerStats = await getUserStats(userId, roadmapId);
    } catch (_) {}
  }

  return {
    roadmapTitle: roadmap?.title || "Learning Roadmap",
    topicTitle: topic?.topicTitle || topicId || "Topic",
    stepId,
    stepOrder,
    totalSteps,
    stepLevel: deriveStepLevel(stepOrder, totalSteps),
    videoId: resolvedVideoId,
    masteryLevel: learnerStats.masteryScore ?? 0.5,
    confusionLevel: learnerStats.confusionLevel ?? 0.5,
  };
};

module.exports = {
  deriveStepLevel,
  extractVideoIdFromUrl,
  fetchYouTubeTranscript,
  searchYouTubeCandidates,
  resolveStepAndVideoContext,
};
