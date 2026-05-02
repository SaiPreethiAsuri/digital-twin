const mongoose = require("mongoose");
require("dotenv").config();

const User = require("./models/User");
const UserContentInteraction = require("./models/UserContentInteraction");
const UserTopicProgress = require("./models/UserTopicProgress");
const RewardLog = require("./models/RewardLog");

async function resetState() {
  try {
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
    console.log("✅ Connected to MongoDB");

    // 1. Clear Interactions
    const intRes = await UserContentInteraction.deleteMany({});
    console.log(`✅ Cleared ${intRes.deletedCount} UserContentInteractions`);

    // 2. Clear Progress
    const progRes = await UserTopicProgress.deleteMany({});
    console.log(`✅ Cleared ${progRes.deletedCount} UserTopicProgress documents`);

    // 3. Clear Reward Logs
    const rewRes = await RewardLog.deleteMany({});
    console.log(`✅ Cleared ${rewRes.deletedCount} RewardLogs`);

    // 4. Reset User profile arrays
    const userRes = await User.updateMany({}, {
      $set: {
        confusionTopics: [],
        clarityTopics: [],
        confusionLevel: 0
      }
    });
    console.log(`✅ Reset clarity/confusion topics and level for ${userRes.modifiedCount} users`);

    console.log("🎉 All simulation states successfully cleared!");
    process.exit(0);
  } catch (err) {
    console.error("❌ Reset failed:", err);
    process.exit(1);
  }
}

resetState();
