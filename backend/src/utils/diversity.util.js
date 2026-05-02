const applyDiversityBalancing = (rankedVideos, limit = 6) => {
  if (!rankedVideos.length) return [];

  const selected = [];
  const usedIds = new Set();

  const categories = ["hands-on", "conceptual", "visual"];

  // Step 1️⃣: Ensure 1 from each category (if available)
  for (const category of categories) {
    const video = rankedVideos.find(
      v =>
        v.contentCategory === category &&
        !usedIds.has(v.videoId)
    );

    if (video) {
      selected.push(video);
      usedIds.add(video.videoId);
    }
  }

  // Step 2️⃣: Fill remaining slots by ranking order
  for (const video of rankedVideos) {
    if (selected.length >= limit) break;

    if (!usedIds.has(video.videoId)) {
      selected.push(video);
      usedIds.add(video.videoId);
    }
  }

  return selected.slice(0, limit);
};

module.exports = { applyDiversityBalancing };
