db.contents.deleteMany({ topicId: { $in: ['html_css_basics', 'javascript_fundamentals'] } });
db.usertopicprogresses.updateMany(
  { topicId: { $in: ['html_css_basics', 'javascript_fundamentals'] } },
  { $set: { activeRecommendations: [], status: 'NOT_STARTED' } }
);
console.log("Stale React Roadmap content flushed.");
