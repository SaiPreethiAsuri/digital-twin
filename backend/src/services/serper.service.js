const axios = require("axios");
const Content = require("../../models/Content");

/**
 * Technical Web Search (The Sergeant API Gateway)
 * Fetches high-fidelity technical articles and documentation.
 */
const searchWebArticles = async (topicTitle, topicId = "") => {
  const SERPER_API_KEY = process.env.SERPER_API_KEY;
  const USE_REAL_API = process.env.USE_REAL_API === 'true';

  console.log(`[Web Search] 🌐 Discovery initiated for article: "${topicTitle}"`);

  // --- 1. MOCK FALLBACK (DEVELOPMENT MODE) ---
  if (!SERPER_API_KEY || !USE_REAL_API) {
    console.log(`[Web Search] 🧪 Using Mock Article Discovery.`);
    return generateMockArticles(topicTitle, topicId);
  }

  try {
    // --- 2. SERPER.DEV INTEGRATION ---
    const response = await axios.post(
      "https://google.serper.dev/search",
      {
        q: `${topicTitle} technical documentation guide article`,
        num: 5
      },
      {
        headers: {
          "X-API-KEY": SERPER_API_KEY,
          "Content-Type": "application/json",
        },
      }
    );

    const results = response.data.organic || [];
    const articles = results.map((item, index) => ({
      contentId: `web_${Buffer.from(item.link).toString('base64').slice(0, 12)}`,
      topicId,
      title: item.title,
      description: item.snippet,
      contentLink: item.link,
      contentType: "article",
      contentCategory: "article",
      hostname: new URL(item.link).hostname,
      rankingScore: 90 - index,
      isMock: false
    }));

    // Cache the best one automatically
    if (articles.length > 0) {
        await Content.updateOne(
            { contentId: articles[0].contentId },
            { $set: articles[0] },
            { upsert: true }
        );
    }

    return articles;

  } catch (error) {
    console.error("[Web Search] ❌ Serper API Error:", error.message);
    return generateMockArticles(topicTitle, topicId);
  }
};

const generateMockArticles = (topicTitle, topicId) => {
  return [
    {
      contentId: `mock_web_${topicId}_1`,
      topicId,
      title: `Expert Guide: ${topicTitle} Foundations`,
      description: `A comprehensive deep dive into the core principles of ${topicTitle}, covering architecture, common patterns, and industry best practices.`,
      contentLink: `https://docs.digital-twin.ai/guides/${topicId}`,
      contentType: "article",
      contentCategory: "article",
      hostname: "docs.digital-twin.ai",
      rankingScore: 100,
      isMock: true
    }
  ];
};

module.exports = { searchWebArticles };
