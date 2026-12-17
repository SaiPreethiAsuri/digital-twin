const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
require("../src/config/loadEnv");

const RewardLog = require("../models/RewardLog");

const MONGO_URI = process.env.MONGO_URI;

const exportRewardLog = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("MongoDB connected");

    const logs = await RewardLog.find({
      result: { $in: ["PASSED", "FAILED"] }
    }).lean();

    if (!logs.length) {
      console.log("No reward logs found.");
      process.exit();
    }

    console.log(`Exporting ${logs.length} records...`);

    const csvHeaders = [
      "masteryScore",
      "diversityScore",
      "overallSuccessRate",
      "totalAttempts",
      "durationSeconds",
      "contentType",
      "recentFailures",
      "success"
    ];

    const rows = logs.map(log => {
      return [
        log.masteryScore || 0,
        log.diversityScore || 0,
        log.overallSuccessRate || 0,
        log.totalAttempts || 0,
        log.durationSeconds || 0,
        log.contentType,
        log.recentFailures,
        log.result === "PASSED" ? 1 : 0
      ].join(",");
    });

    const csvContent =
      csvHeaders.join(",") + "\n" + rows.join("\n");

    const filePath = path.join(
      __dirname,
      "reward_log_dataset.csv"
    );

    fs.writeFileSync(filePath, csvContent);

    console.log("Export complete.");
    console.log("Saved to:", filePath);

    process.exit();
  } catch (error) {
    console.error("Export failed:", error);
    process.exit(1);
  }
};

exportRewardLog();