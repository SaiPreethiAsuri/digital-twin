const mongoose = require("mongoose");
const UserContentInteraction = require("../models/UserContentInteraction");
require("dotenv").config({ path: ".env" });

const API_BASE = "http://localhost:5000/api";
const USER_ID = "bootstrap_user";
const ROADMAP_ID = "bootstrap_roadmap";
const STEP_ID = "bootstrap_step";
const TOPIC_ID = "bootstrap_topic";

async function simulateInteraction(name, result, score, duration, interactionId) {
    console.log(`\n>>> SCENARIO: ${name}`);
    console.log(`    Result: ${result}, Score: ${score}, Duration: ${duration}s`);

    try {
        // 1. Create the interaction record in DB so backend validation passes
        await UserContentInteraction.create({
            interactionId: interactionId,
            userId: USER_ID,
            roadmapId: ROADMAP_ID,
            stepId: STEP_ID,
            topicId: TOPIC_ID,
            contentId: "bootstrap_content",
            contentType: "video",
            startedAt: new Date(Date.now() - duration * 1000),
            durationSeconds: duration,
            quizScore: score,
            result: "IN_PROGRESS"
        });

        // 2. Trigger the outcome via API
        const response = await fetch(`${API_BASE}/topic/result`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: USER_ID,
                roadmapId: ROADMAP_ID,
                stepId: STEP_ID,
                topicId: TOPIC_ID,
                interactionId: interactionId,
                result: result,
                quizScore: score,
                durationSeconds: duration
            })
        });


        const data = await response.json();
        
        if (response.ok) {
            console.log(`✅ SUCCESS: Reward Generated: ${data.reward.toFixed(3)}`);
            if (data.rewardComponents) {
              console.log(`   Breakdown: Mastery: ${data.rewardComponents.masteryContribution.toFixed(2)}, Confusion: ${data.rewardComponents.confusionContribution.toFixed(2)}`);
            }
        } else {
            console.error(`❌ FAILED: ${data.error}`);
        }
    } catch (err) {
        console.error("Simulation error:", err.message);
    }
}

async function runDemo() {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
        console.log("🚀 Starting Prototype Demo Simulation...");

        // Scenario 1: The "Deep Learner" (Clarity Path)
        await simulateInteraction(
            "Deep Learning (High Score + High Time)",
            "PASSED",
            1.0,
            120,
            `interaction_deep_${Date.now()}`
        );

        await new Promise(r => setTimeout(r, 2000));

        // Scenario 2: The "Skimmer" (Confusion/Skimming Penalty)
        await simulateInteraction(
            "The Skimmer (High Score + Very Low Time)",
            "PASSED",
            0.9,
            15,
            `interaction_skim_${Date.now()}`
        );

        await new Promise(r => setTimeout(r, 2000));

        // Scenario 3: The "Struggle" (Confusion Path)
        await simulateInteraction(
            "The Struggle (Low Score + High Time)",
            "FAILED",
            0.3,
            200,
            `interaction_fail_${Date.now()}`
        );

        console.log("\n🏁 Demo Loop Completed. Check the UI Reward Vitals panel!");
        process.exit(0);
    } catch (err) {
        console.error("Demo failed:", err);
        process.exit(1);
    }
}

runDemo();

