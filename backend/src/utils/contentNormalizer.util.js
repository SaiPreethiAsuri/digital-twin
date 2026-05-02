const normalizeYouTubeContent = (video, topicId, contentType = "video") => {
  return {
    contentId: `yt_${video.videoId}_${topicId}_${contentType}`,

    topicId,

    contentType,

    contentCategory: video.contentCategory,

    title: video.title,

    contentLink: `https://www.youtube.com/watch?v=${video.videoId}`,

    durationSeconds: video.durationSeconds,

    rankingScore: video.rankingScore,

    metadata: {
      viewCount: video.viewCount,
      likeCount: video.likeCount,
      commentCount: video.commentCount,
    },
  };
};

module.exports = { normalizeYouTubeContent };
