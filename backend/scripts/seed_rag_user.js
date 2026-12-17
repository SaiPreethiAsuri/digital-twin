const mongoose = require('mongoose');
const UserContentInteraction = require('../models/UserContentInteraction');
const RewardLog = require('../models/RewardLog');
const UserTopicProgress = require('../models/UserTopicProgress');
const Roadmap = require('../models/Roadmap');
const RoadmapStep = require('../models/RoadmapStep');
const User = require('../models/User');
const crypto = require('crypto');

const MONGO_URI = 'mongodb://127.0.0.1:27017/digital_twin_learning';
const USER_ID = 'user_1775988885264';
const ROADMAP_ID = 'roadmap_1778926162650';

async function seed() {
    await mongoose.connect(MONGO_URI);
    console.log("Connected to DB");

    const roadmap = await Roadmap.findOne({ roadmapId: ROADMAP_ID });
    if (!roadmap) {
        console.error("Roadmap not found");
        process.exit(1);
    }

    const steps = await RoadmapStep.find({ stepId: { $in: roadmap.stepIds } }).sort({ stepOrder: 1 });
    const allTopicIds = steps.flatMap(s => s.topicIds);

    // Update User with some cognitive state
    await User.findOneAndUpdate(
        { userId: USER_ID },
        { 
            $set: { 
                clarityTopics: allTopicIds.slice(0, 3), 
                confusionTopics: allTopicIds.slice(3, 5) 
            } 
        }
    );

    // Iterate last 10 days
    for (let i = 0; i < 10; i++) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        
        // Pick a random step from the roadmap
        const step = steps[Math.floor(Math.random() * steps.length)];
        const topicId = step.topicIds[Math.floor(Math.random() * step.topicIds.length)];

        const dailyDuration = Math.floor(Math.random() * 3600) + 3600; 
        const interactionsCount = Math.floor(Math.random() * 2) + 1;
        
        for (let j = 0; j < interactionsCount; j++) {
            const subDuration = Math.floor(dailyDuration / interactionsCount);
            const interactionId = `rag_seed_${crypto.randomUUID().substring(0, 8)}_${date.getTime()}`;
            const isSuccess = Math.random() > 0.2;

            await UserContentInteraction.create({
                interactionId,
                userId: USER_ID,
                roadmapId: ROADMAP_ID,
                stepId: step.stepId,
                topicId: topicId,
                contentId: `rag_content_${topicId}_${j}`,
                contentType: "visual",
                durationSeconds: subDuration,
                result: isSuccess ? "PASSED" : "FAILED",
                quizScore: isSuccess ? 0.85 : 0.4,
                modelUsed: "RULE",
                createdAt: date
            });

            await RewardLog.create({
                userId: USER_ID,
                roadmapId: ROADMAP_ID,
                stepId: step.stepId,
                topicId: topicId,
                contentType: "visual",
                recentFailures: isSuccess ? 0 : 1,
                reward: isSuccess ? 5.0 : -2.0,
                masteryScore: 0.4 + (i * 0.05),
                overallSuccessRate: 0.8,
                totalAttempts: i + 1,
                durationSeconds: subDuration,
                result: isSuccess ? "PASSED" : "FAILED",
                modelUsed: "RULE",
                createdAt: date,
                masteryContribution: isSuccess ? 0.3 : 0,
                confusionContribution: isSuccess ? 0.2 : -0.2,
                rawDeltas: {
                    dM: isSuccess ? 0.3 : 0,
                    dC: isSuccess ? 0.2 : -0.2,
                    S_t: 0.9,
                    D_t: 0.7,
                    L_t: isSuccess ? 1 : 0
                }
            });

            // Sync UserTopicProgress for UI to show "COMPLETED"
            if (isSuccess) {
                await UserTopicProgress.findOneAndUpdate(
                    { userId: USER_ID, roadmapId: ROADMAP_ID, topicId: topicId },
                    {
                        userId: USER_ID,
                        roadmapId: ROADMAP_ID,
                        stepId: step.stepId,
                        topicId: topicId,
                        status: "COMPLETED",
                        lastAttemptResult: "PASSED",
                        effectiveContentId: `rag_content_${topicId}_${j}`
                    },
                    { upsert: true }
                );
            }
        }
        
        console.log(`Day -${i}: Metrics, Progress, and Duration seeded.`);
    }

    console.log("✅ Full RAG sync complete for user.");
    process.exit(0);
}

seed().catch(console.error);
