const { computeStepReward } = require("./backend/src/utils/reward.util");
const mongoose = require("mongoose");
require("dotenv").config({ path: "backend/.env" });

async function test() {
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
    
    const mockInteraction = {
        quizScore: 1.0,
        durationSeconds: 120,
        contentType: "video",
        status: "COMPLETED"
    };

    const result = await computeStepReward(mockInteraction);
    console.log("Result:", JSON.stringify(result, null, 2));
    process.exit(0);
}

test();
