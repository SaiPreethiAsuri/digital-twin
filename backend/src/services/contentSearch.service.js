const Content = require("../../models/Content");
const Topic = require("../../models/Topic");
const { normalizeYouTubeContent } = require("../utils/contentNormalizer.util");
const { searchYouTubeOptimized } = require("../services/youtube.service");

const SUPPORTED_CONTENT_TYPES = ["visual", "conceptual", "hands_on", "article"];
const MIN_CONTENT_PER_TYPE = 1;
const MAX_RESULTS_PER_SEARCH = 3;

const SEARCH_CATEGORIES_BY_CONTENT_TYPE = {
  visual: ["visual", "overview"],
  conceptual: ["conceptual", "theoretical"],
  hands_on: ["hands-on", "hands_on"],
  article: ["article", "documentation"]
};

const filterByContentTypeSignal = (videos, contentType) => {
  if (contentType === "hands_on") {
    return videos.filter(v => v.contentCategory === "hands-on");
  }

  if (contentType === "article" || contentType === "conceptual") {
    return videos.filter(v => v.contentCategory === "conceptual");
  }

  return videos;
};


const triggerSearchForTopic = async (topicId, contextTitle = "", roadmapId = "") => {
  try {
    const topic = await Topic.findOne({ topicId })
      .select("topicTitle")
      .lean();
    
    const searchTerm = topic?.topicTitle || topicId;

    // --- UNIQUNESS GUARD: Pre-load already assigned video IDs for this topic ---
    const existingContent = await Content.find({ topicId }).select("videoId").lean();
    const usedVideoIds = new Set(existingContent.map(c => c.videoId).filter(Boolean));

    console.log(`[Discovery] 🛡️ Found ${usedVideoIds.size} existing videos. Ensuring multi-modal uniqueness for: ${searchTerm}`);

    for (const contentType of SUPPORTED_CONTENT_TYPES) {
      /* ---------- CHECK EXISTING COUNT ---------- */
      const existingCount = await Content.countDocuments({
        topicId,
        contentType,
      });

      if (existingCount >= MIN_CONTENT_PER_TYPE) {
        continue;
      }

      /* ---------- ARTICLE DISCOVERY (SERPER) ---------- */
      if (contentType === "article") {
        console.log(`[Discovery] 🌐 Fetching technical articles for: ${searchTerm}`);
        const { searchWebArticles } = require("../services/serper.service");
        const articles = await searchWebArticles(searchTerm, topicId);
        
        for (const article of articles) {
            await Content.updateOne(
                { contentId: article.contentId },
                { $set: article },
                { upsert: true }
            );
        }
        continue;
      }

      /* ---------- VIDEO DISCOVERY (YOUTUBE) ---------- */
      console.log(`[Discovery] 🎥 Fetching style-specific content for ${topicId}: ${contentType}`);
      const styleResults = await searchYouTubeOptimized(searchTerm, contentType, contextTitle, topicId, roadmapId, Array.from(usedVideoIds));
      
      // Filter out videos already used in other slots for this topic
      const uniqueResults = styleResults.filter(v => !usedVideoIds.has(v.videoId || v.id));
      const selectedVideos = (uniqueResults.length ? uniqueResults : styleResults).slice(0, MAX_RESULTS_PER_SEARCH);

      for (const video of selectedVideos) {
        const normalizedContent = normalizeYouTubeContent(
          video,
          topicId,
          contentType
        );

        usedVideoIds.add(video.videoId || video.id);

        await Content.updateOne(
          { contentId: normalizedContent.contentId },
          normalizedContent,
          { upsert: true }
        );
      }
    }
  } catch (error) {
    console.error(
      `Content search failed for topic ${topicId}:`,
      error
    );
  }
};

module.exports = { triggerSearchForTopic };
