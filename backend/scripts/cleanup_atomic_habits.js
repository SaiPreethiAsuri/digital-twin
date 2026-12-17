const mongoose = require('mongoose');
const UserContentInteraction = require('../models/UserContentInteraction');
const RewardLog = require('../models/RewardLog');
const UserTopicProgress = require('../models/UserTopicProgress');

const MONGO_URI = 'mongodb://127.0.0.1:27017/digital_twin_learning';
const ROADMAP_IDS = ['roadmap_1778035798104', 'roadmap_1778925970856']; // All Atomic Habits Roadmap IDs

async function cleanup() {
    try {
        await mongoose.connect(MONGO_URI);
        console.log("Connected to database...");

        const intRes = await UserContentInteraction.deleteMany({ roadmapId: { $in: ROADMAP_IDS } });
        console.log(`Deleted ${intRes.deletedCount} UserContentInteraction records.`);

        const rewRes = await RewardLog.deleteMany({ roadmapId: { $in: ROADMAP_IDS } });
        console.log(`Deleted ${rewRes.deletedCount} RewardLog records.`);

        const progRes = await UserTopicProgress.deleteMany({ roadmapId: { $in: ROADMAP_IDS } });
        console.log(`Deleted ${progRes.deletedCount} UserTopicProgress records.`);

        console.log("✅ Cleanup of Atomic Habits interactions complete.");
    } catch (error) {
        console.error("Error during cleanup:", error);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
}

cleanup();
