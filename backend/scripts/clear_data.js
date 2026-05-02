const mongoose = require("mongoose");
require("dotenv").config();

async function clearAllData() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
  console.log("Connected to MongoDB...");

  try {
    // 1. Clear Interactions
    await mongoose.connection.collection("usercontentinteractions").deleteMany({});
    console.log("✅ UserContentInteraction cleared.");

    // 2. Clear Rewards
    await mongoose.connection.collection("rewardlogs").deleteMany({});
    console.log("✅ RewardLog cleared.");

    // 3. Clear Progress
    await mongoose.connection.collection("usertopicprogresses").deleteMany({});
    console.log("✅ UserTopicProgress cleared.");

    // 4. Reset User Profiles
    await mongoose.connection.collection("users").updateMany({}, {
      $set: {
        clarityTopics: [],
        confusionTopics: [],
        confusionLevel: 0,
        masteryScore: 0
      }
    });
    console.log("✅ User Profiles reset.");

    console.log("\n✨ System is now a Clean Slate.");
  } catch (err) {
    console.error("Cleanup failed:", err);
  } finally {
    process.exit(0);
  }
}

clearAllData();
