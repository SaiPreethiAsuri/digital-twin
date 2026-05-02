const mongoose = require('mongoose');
require('dotenv').config();
const Topic = require('../models/Topic');
const Roadmap = require('../models/Roadmap');
const RoadmapStep = require('../models/RoadmapStep');
const { generateYouTubeSearchQueries } = require('../src/services/ai.service');

async function backfill() {
  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected.");

    const topics = await Topic.find({ 
      $or: [
        { aiSearchQuery: { $exists: false } },
        { aiSearchQuery: { $eq: null } },
        { aiSearchQuery: { $eq: "" } }
      ]
    });

    console.log(`Found ${topics.length} topics to update.`);

    for (const topic of topics) {
      try {
        const stepDoc = await RoadmapStep.findOne({ topicIds: topic.topicId }).lean();
        const roadmapDoc = stepDoc ? await Roadmap.findOne({ stepIds: stepDoc.stepId }).lean() : null;
        const contextTitle = roadmapDoc ? roadmapDoc.title : "AI Product Management";

        console.log(`Generating query for: ${topic.topicTitle} (Context: ${contextTitle})...`);
        
        let queries = [];
        let success = false;
        let attempts = 0;
        
        while (!success && attempts < 3) {
          attempts++;
          try {
            queries = await generateYouTubeSearchQueries(topic.topicTitle, contextTitle);
            success = true;
          } catch (err) {
            if (err.message.includes("429")) {
              console.log("⚠️ Rate limited (429). Waiting 35 seconds to retry...");
              await new Promise(r => setTimeout(r, 35000));
            } else {
              throw err;
            }
          }
        }
        
        if (queries && queries.length > 0) {
          topic.aiSearchQuery = queries[0];
          await topic.save();
          console.log(`✅ Updated: ${topic.topicTitle} -> ${topic.aiSearchQuery}`);
        } else {
          console.log(`⚠️ Skiped: ${topic.topicTitle} (No queries generated)`);
        }

        // Delay to avoid 429
        await new Promise(r => setTimeout(r, 4500));
      } catch (err) {
        console.error(`❌ Failed to update ${topic.topicTitle}:`, err.message);
      }
    }

    console.log("Backfill complete!");
    process.exit(0);
  } catch (err) {
    console.error("Fatal error:", err);
    process.exit(1);
  }
}

backfill();
