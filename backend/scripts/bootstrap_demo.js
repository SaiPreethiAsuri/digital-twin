const mongoose = require("mongoose");
require("dotenv").config({ path: ".env" });

const User = require("../models/User");
const Topic = require("../models/Topic");
const Roadmap = require("../models/LearningRoadmap");
const UserRoadmap = require("../models/UserRoadmap");
const UserTopicProgress = require("../models/UserTopicProgress");


async function bootstrap() {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
        console.log("Connected to DB...");

        const userId = "bootstrap_user";
        const topicId = "bootstrap_topic";
        const roadmapId = "bootstrap_roadmap";
        const stepId = "bootstrap_step";

        // Create User
        await User.findOneAndUpdate(
            { userId },
            { userId, role: "LEARNER", confusionLevel: 0 },
            { upsert: true, new: true }
        );

        // Create Topic
        await Topic.findOneAndUpdate(
            { topicId },
            { topicId, topicTitle: "Bootstrap Fundamental Topic", complexityScore: 0.5 },
            { upsert: true, new: true }
        );

        // Create Roadmap
        const roadmap = await Roadmap.findOneAndUpdate(
            { userId }, // Simple check
            { 
                userId,
                goal: "Master the Prototype",
                roadmap: [{ week: 1, focus: "Demo", topics: [topicId], estimatedHours: 5 }]
            },
            { upsert: true, new: true }
        );

        // Enroll User
        await UserRoadmap.findOneAndUpdate(
            { userId, roadmapId },
            { userId, roadmapId },
            { upsert: true, new: true }
        );

        // Progress
        await UserTopicProgress.findOneAndUpdate(
            { userId, topicId, roadmapId },
            { 
                userId, topicId, roadmapId, stepId, 
                status: "NOT_STARTED", 
                lastAttemptResult: "NONE" 
            },
            { upsert: true, new: true }
        );

        console.log("✅ Bootstrap data ready for simulation!");
        process.exit(0);
    } catch (err) {
        console.error("Bootstrap failed:", err);
        process.exit(1);
    }
}

bootstrap();
