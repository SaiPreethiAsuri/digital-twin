const mongoose = require("mongoose");
require("../src/config/loadEnv");
const RewardLog = require("../models/RewardLog");

const MONGO_URI = process.env.MONGO_URI;

const CONTENT_TYPES = ["video", "article", "hands_on"];

const randomBetween = (min, max) =>
  Math.random() * (max - min) + min;

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

const simulate = async () => {
  await mongoose.connect(MONGO_URI);
  console.log("Mongo connected");

  const NUM_ROWS = 400;

  for (let i = 0; i < NUM_ROWS; i++) {

    // Simulate learner state
    const masteryScore = randomBetween(0.1, 0.9);
    const diversityScore = randomBetween(0.1, 1.0);
    const overallSuccessRate = masteryScore;
    const totalAttempts = Math.floor(randomBetween(1, 50));
    const durationSeconds = Math.floor(randomBetween(60, 900));
    const recentFailures = Math.floor(randomBetween(0, 3));

    const contentType =
      CONTENT_TYPES[Math.floor(Math.random() * 3)];

    // ----- PASS probability logic (controlled pattern) -----

    let base = masteryScore * 2; // mastery helps

    if (contentType === "video" && masteryScore < 0.4)
      base += 0.8;

    if (contentType === "hands_on" && masteryScore >= 0.4 && masteryScore < 0.7)
      base += 0.8;

    if (contentType === "article" && masteryScore >= 0.7)
      base += 0.8;

    base -= recentFailures * 0.5;
    base += durationSeconds / 1000;

    const passProbability = sigmoid(base - 1);

    const success = Math.random() < passProbability;
    const result = success ? "PASSED" : "FAILED";

    const reward =
      (success ? 1 : -0.5) +
      masteryScore * 0.3 +
      diversityScore * 0.1;

    await RewardLog.create({
      userId: "sim_user",
      roadmapId: "sim_roadmap",
      stepId: "sim_step",
      topicId: "sim_topic",
      contentType,
      modelUsed: "RULE",
      rankingScore: randomBetween(0.5, 0.9),
      reward,
      masteryScore,
      diversityScore,
      overallSuccessRate,
      totalAttempts,
      durationSeconds,
      result,
      recentFailures
    });
  }

  console.log("Simulation complete.");
  process.exit();
};

simulate();
