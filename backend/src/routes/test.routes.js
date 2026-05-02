const express = require("express");
const router = express.Router();
const { searchYouTubeOptimized } = require("../services/youtube.service");

router.get("/youtube-test", async (req, res) => {
  try {
    const { topic,domain } = req.query;

    if (!topic) {
      return res.status(400).json({
        message: "Topic is required",
      });
    }

    const query = domain
      ? `${topic} ${domain}`
      : topic;

    const results = await searchYouTubeOptimized(query);

    res.status(200).json(results);
  } catch (err) {
    console.error("Optimized YouTube search failed:", err);
    res.status(500).json({
      error: "YouTube API failed",
    });
  }
});

module.exports = router;
