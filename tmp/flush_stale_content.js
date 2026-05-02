const mongoose = require('mongoose');

// Absolute paths to models
const Content = require('c:/_projects/digital-twin/backend/models/Content');
const UserTopicProgress = require('c:/_projects/digital-twin/backend/models/UserTopicProgress');

async function flush() {
  await mongoose.connect('mongodb://localhost:27017/digital-twin');
  console.log("Connected to MongoDB...");

  const topicsToFlush = ['html_css_basics', 'javascript_fundamentals'];
  
  console.log(`Flushing content for: ${topicsToFlush.join(', ')}`);
  
  const contentRes = await Content.deleteMany({ topicId: { $in: topicsToFlush } });
  const progressRes = await UserTopicProgress.updateMany(
    { topicId: { $in: topicsToFlush } },
    { $set: { activeRecommendations: [], status: 'NOT_STARTED' } }
  );

  console.log(`Deleted ${contentRes.deletedCount} content entries.`);
  console.log(`Reset ${progressRes.modifiedCount} progress entries.`);

  await mongoose.disconnect();
}

flush().catch(console.error);
