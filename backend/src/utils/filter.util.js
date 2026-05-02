const filterVideos = (videos, contextTitle = "", topicTitle = "") => {
  // Extract keywords from the roadmap title (e.g., "Agentic AI" -> ["agentic", "ai"])
  const contextKeywords = contextTitle.toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(' ')
    .filter(w => w.length > 2 && !['and', 'the', 'for', 'with', 'intro', 'roadmap', 'guide'].includes(w));

  // Extract keywords from the specific topic title (e.g., "Prometheus" -> ["prometheus"])
  const topicKeywords = (topicTitle || "").toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(' ')
    .filter(w => w.length >= 3);

  return videos.filter((video) => {
    const title = (video.title || "").toLowerCase();

    // 🏆 INCLUSIVE RELEVANCE GUARD: Ensure at least one core keyword (Topic OR Context) is in the title
    if (topicKeywords.length > 0 || contextKeywords.length > 0) {
       const matchesTopic = topicKeywords.some(kw => title.includes(kw));
       const matchesContext = contextKeywords.some(kw => title.includes(kw));
       
       // If it matches the specific topic, KEEP IT (Specialization is good!)
       // If it doesn't match the topic, it MUST match the context roadmap
       if (!matchesTopic && !matchesContext) return false;
    }

    // ❌ Remove very short videos
    if (video.durationSeconds < 120) {
      return false;
    }

    // ❌ Remove extremely long videos unless course
    if (
      video.durationSeconds > 10800 // 3 hours
    ) {
      return false;
    }

    // ❌ Remove very low engagement
    if (
      video.viewCount < 500 &&
      video.likeCount < 10
    ) {
      return false;
    }

    return true;
  });
};

module.exports = { filterVideos };
