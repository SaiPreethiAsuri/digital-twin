const mongoose = require('mongoose');
require('../src/config/loadEnv');
const User = require('../models/User');
const UserContentInteraction = require('../models/UserContentInteraction');
const RewardLog = require('../models/RewardLog');
const UserTopicProgress = require('../models/UserTopicProgress');
const Roadmap = require('../models/Roadmap');
const RoadmapStep = require('../models/RoadmapStep');
const Content = require('../models/Content');
const crypto = require('crypto');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/digital_twin_learning';

async function seed() {
    console.log(`Connecting to ${MONGO_URI}...`);
    await mongoose.connect(MONGO_URI);
    console.log("Connected to DB");

    const users = await User.find({});
    const roadmaps = await Roadmap.find({});
    const contents = await Content.find({});

    if (users.length === 0 || roadmaps.length === 0) {
        console.log("Insufficient data to seed. Please ensure users and roadmaps exist.");
        process.exit(0);
    }

    console.log(`Found ${users.length} users and ${roadmaps.length} roadmaps.`);

    for (const user of users) {
        console.log(`\n--- Seeding for user: ${user.name || user.userId} ---`);
        
        // Pick 1-2 roadmaps for this user
        const userRoadmaps = roadmaps.sort(() => 0.5 - Math.random()).slice(0, 2);

        for (const roadmap of userRoadmaps) {
            console.log(`  Roadmap: ${roadmap.title}`);
            
            const steps = await RoadmapStep.find({ stepId: { $in: roadmap.stepIds } }).sort({ stepOrder: 1 });
            if (steps.length === 0) continue;

            // Iterate through last 10 days to ensure continuous data
            for (let dayOffset = 0; dayOffset < 10; dayOffset++) {
                const date = new Date();
                date.setDate(date.getDate() - dayOffset);
                date.setHours(Math.floor(Math.random() * 8) + 9, Math.floor(Math.random() * 60)); // Morning/Afternoon sessions

                // Pick a random step and topic for this day
                const step = steps[Math.floor(Math.random() * steps.length)];
                const topicId = step.topicIds[Math.floor(Math.random() * step.topicIds.length)];
                
                const topicContents = contents.filter(c => c.topicId === topicId);
                if (topicContents.length === 0) continue;

                const content = topicContents[Math.floor(Math.random() * topicContents.length)];
                const duration = Math.floor(Math.random() * 600) + 300; // 5-15 mins
                const success = Math.random() > 0.3;
                const result = success ? "PASSED" : "FAILED";
                
                const interactionId = `seed_daily_${crypto.randomUUID().substring(0, 8)}_${date.getTime()}`;

                await UserContentInteraction.create({
                    interactionId,
                    userId: user.userId,
                    roadmapId: roadmap.roadmapId,
                    stepId: step.stepId,
                    topicId: topicId,
                    contentId: content.contentId,
                    contentType: content.contentType || "video",
                    startedAt: date,
                    endedAt: new Date(date.getTime() + duration * 1000),
                    durationSeconds: duration,
                    result: result,
                    quizScore: success ? (0.75 + Math.random() * 0.25) : (Math.random() * 0.5),
                    modelUsed: "RULE",
                    wasRecommended: true,
                    createdAt: date
                });

                await RewardLog.create({
                    userId: user.userId,
                    roadmapId: roadmap.roadmapId,
                    stepId: step.stepId,
                    topicId: topicId,
                    contentType: content.contentType || "video",
                    recentFailures: success ? 0 : 1,
                    reward: success ? (3 + Math.random() * 2) : -1.5,
                    masteryScore: 0.2 + (dayOffset * 0.05),
                    overallSuccessRate: 0.7,
                    totalAttempts: dayOffset + 1,
                    durationSeconds: duration,
                    result: result,
                    modelUsed: "RULE",
                    createdAt: date
                });

                // Update Progress to COMPLETED if passed at least once
                if (success) {
                    await UserTopicProgress.findOneAndUpdate(
                        { userId: user.userId, roadmapId: roadmap.roadmapId, topicId: topicId },
                        {
                            userId: user.userId,
                            roadmapId: roadmap.roadmapId,
                            stepId: step.stepId,
                            topicId: topicId,
                            status: "COMPLETED",
                            lastAttemptResult: "PASSED",
                            effectiveContentId: content.contentId
                        },
                        { upsert: true }
                    );
                }
            }
        }
    }

    console.log("\n✅ Seeding complete! Database is now populated with interaction history.");
    process.exit(0);
}

seed().catch(err => {
    console.error("❌ Seeding failed:", err);
    process.exit(1);
});
