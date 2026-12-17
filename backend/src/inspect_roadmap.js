const mongoose = require('mongoose');
require('./config/loadEnv');

async function inspect() {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to DB");

    const Roadmap = require('../models/Roadmap');
    const RoadmapStep = require('../models/RoadmapStep');
    const Content = require('../models/Content');

    const roadmapId = 'roadmap_1776045285199';
    const roadmap = await Roadmap.findOne({ roadmapId });

    if (!roadmap) {
        console.error("Roadmap not found in DB!");
        process.exit(1);
    }

    console.log(`Found Roadmap: ${roadmap.title}`);
    console.log(`Steps IDs: ${roadmap.stepIds.length}`);

    const steps = await RoadmapStep.find({ stepId: { $in: roadmap.stepIds } }).sort({ stepOrder: 1 });
    console.log(`First Step Topics: ${steps[0]?.topicIds.join(', ')}`);

    const firstTopicId = steps[0]?.topicIds[0];
    const contents = await Content.find({ topicId: firstTopicId });
    console.log(`Contents in DB for topic ${firstTopicId}: ${contents.length}`);

    // Now test the API via local fetch
    console.log("\nTesting API response via localhost:5000...");
    try {
        const response = await fetch(`http://localhost:5000/api/roadmap/${roadmapId}/learning-data?userId=bootstrap_user`);
        const data = await response.json();
        console.log("API Status:", response.status);
        console.log("Steps in JSON:", data.steps?.length);
        const firstTopicNode = data.steps?.[0]?.topics?.[0];
        console.log("First Topic Content Count:", firstTopicNode?.contents?.length);
    } catch (e) {
        console.error("API Fetch Error:", e.message);
    }

    process.exit(0);
}

inspect();
