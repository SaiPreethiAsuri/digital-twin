const { callLLM } = require('./src/services/ai.service');
require('dotenv').config();

async function testGroq() {
    console.log("🚀 Testing LLM Routing...");
    
    if (!process.env.GROQ_API_KEY) {
        console.error("❌ GROQ_API_KEY is missing in .env");
        process.exit(1);
    }

    try {
        console.log("\n--- Test 1: Chat Response (Should use 8B) ---");
        const chat = await callLLM({
            systemPrompt: "You are a helpful assistant.",
            userPrompt: "Say 'Hello from Groq LPU!'",
            temperature: 0.5,
            asJson: false
        });
        console.log("Response:", chat);

        console.log("\n--- Test 2: Structured Output (Should use 70B) ---");
        const json = await callLLM({
            systemPrompt: "Return a JSON object with a 'greeting' field.",
            userPrompt: "Greet the user.",
            temperature: 0.1,
            asJson: true
        });
        console.log("Response:", JSON.stringify(json, null, 2));

        console.log("\n✅ All Groq tests passed!");
    } catch (error) {
        console.error("❌ Test failed:", error);
    }
}

testGroq();
