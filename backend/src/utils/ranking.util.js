const normalize = (value, max) => {
  if (!max) return 0;
  return value / max;
};

const calculateRankingScores = (videos, topicTitle = "", contextTitle = "") => {
  if (!videos.length) return [];

  // Find max values for normalization
  const maxViews = Math.max(...videos.map(v => v.viewCount));
  const maxLikes = Math.max(...videos.map(v => v.likeCount));

  const now = new Date();
  
  // 🎯 QUOTA CLARITY: Keywords for both the sub-topic and the main roadmap subject
  // Decreased to 3 characters to support HTML, CSS, JS, SQL, etc.
  const subTopicKeywords = (topicTitle || "").toLowerCase().split(' ').filter(w => w.length >= 3);
  const contextKeywords = (contextTitle || "").toLowerCase()
    .replace(/roadmap|guide|complete|full|mastery/ig, '')
    .split(' ')
    .filter(w => w.length >= 3 && !['and', 'the', 'for', 'with', 'intro'].includes(w));

  return videos.map(video => {
    const title = video.title.toLowerCase();
    const description = (video.description || "").toLowerCase();

    // 🏆 TITLE RELEVANCE BOOST (Sub-Topic)
    let titleBoost = 1.0; 
    let hasHardKeywordMatch = false;

    if (subTopicKeywords.length > 0) {
       const matchedKeywords = subTopicKeywords.filter(kw => title.includes(kw));
       const ratio = matchedKeywords.length / subTopicKeywords.length;
       titleBoost = 1.0 + (ratio * 4.0); // Boost up to 5.0x

       if (matchedKeywords.length > 0) hasHardKeywordMatch = true;

       // 🏎️ SPEED TO VALUE: Ultra-boost if topic starts the title (First 3 words match)
       const titleWords = title.split(' ').slice(0, 3).join(' ');
       const firstTwoWordsOfTopic = (topicTitle || "").toLowerCase().split(' ').slice(0, 2).join(' ');
       if (firstTwoWordsOfTopic && titleWords.includes(firstTwoWordsOfTopic)) {
          titleBoost += 2.5; 
       }
    }

    // 🛑 HARD TOPIC PENALTY: Total irrelevance guard
    // If the tool name isn't in the title, it's likely a generic context hijacker.
    let hardPenalty = 1.0;
    if (subTopicKeywords.length > 0 && !hasHardKeywordMatch) {
       hardPenalty = 0.3; // Severe penalty for context-only matches
    }

    // 🌍 CONTEXT ANCHOR (Main Roadmap Title)
    let contextBoost = 1.0; 
    if (contextKeywords.length > 0) {
       const hasContextInTitle = contextKeywords.some(kw => title.includes(kw));
       const hasContextInDesc = contextKeywords.some(kw => description.includes(kw));
       
       if (hasContextInTitle) {
         contextBoost = 1.5; 
       } else if (hasContextInDesc) {
         contextBoost = 1.2;
       }
       // 🛑 PENALTY REMOVED: Specific tools shouldn't be punished for focus.
    }

    const viewScore = normalize(video.viewCount, maxViews);
    const likeScore = normalize(video.likeCount, maxLikes);

    // Recency score (newer = higher)
    const publishedDate = new Date(video.publishedAt);
    const daysOld = (now - publishedDate) / (1000 * 60 * 60 * 24);
    const recencyScore = 1 / (1 + daysOld / 365); // decay over 1 year

    // Duration suitability
    let durationScore = 0.5;
    if (video.contentCategory === "hands-on") {
      durationScore = (video.durationSeconds >= 300 && video.durationSeconds <= 3600) ? 1 : 0.6;
    } else if (video.contentCategory === "conceptual") {
      durationScore = (video.durationSeconds <= 1800) ? 1 : 0.7;
    }

    // 🛑 DURATION PENALTIES
    let durationPenalty = 1.0;
    if (video.durationSeconds < 120) durationPenalty = 0.2; // Too short for a roadmap level topic
    if (video.durationSeconds > 10800) durationPenalty = 0.5; // Over 3 hours is too broad for a single step

    // Final weighted score (Context & Title are now king!)
    const finalScore =
      (((titleBoost * contextBoost) * 0.45) + // Combining relevance factors
      (viewScore * 0.15) +  
      (likeScore * 0.15) +
      (recencyScore * 0.15) +
      (durationScore * 0.1)) * durationPenalty * hardPenalty;

    return {
      ...video,
      rankingScore: finalScore,
    };
  })
  .sort((a, b) => b.rankingScore - a.rankingScore);
};

module.exports = { calculateRankingScores };
