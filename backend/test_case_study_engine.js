const { generateScenarioQuestion, evaluateResponse } = require('./src/services/aiStudyBuddy.service');
const { callLLM } = require('./src/services/ai.service');
require('dotenv').config();

async function runTestCaseStudyTests() {
    console.log("🚀 Auditing Case-Study Engine...");

    const testTopic = "Authentication Patterns";
    const testRoadmap = "FinTech Security Architect";
    const testFormat = "Visual";

    try {
        console.log("\n--- Test 1: High-Fidelity Scenario Generation ---");
        const scenario = await generateScenarioQuestion(testTopic, testRoadmap, testFormat);
        console.log("GENERATE OUTPUT:", JSON.stringify(scenario, null, 2));

        if (scenario.context.toLowerCase().includes("fintech") || scenario.context.toLowerCase().includes("security")) {
            console.log("✅ Success: Scenario correctly anchored to the roadmap domain.");
        } else {
            console.log("❌ Failure: Scenario was too generic.");
        }

        console.log("\n--- Test 2: Rigorous Evaluation (Detailed vs Generic) ---");
        
        const genericAnswer = "I would just use a library to handle it.";
        const detailedAnswer = "Since we are in a FinTech context with legacy constraints, I would implement a token-based OIDC flow with a dedicated security gateway to avoid downtime while migrating the old SQL-based user store.";

        const genericEval = await evaluateResponse(testTopic, scenario.question, genericAnswer);
        const detailedEval = await evaluateResponse(testTopic, scenario.question, detailedAnswer);

        console.log(`Generic Score: ${genericEval.score} | feedback: ${genericEval.feedback.substring(0, 50)}...`);
        console.log(`Detailed Score: ${detailedEval.score} | feedback: ${detailedEval.feedback.substring(0, 50)}...`);

        if (detailedEval.score > genericEval.score) {
            console.log("✅ Success: Evaluator correctly prioritized context-aware solutions.");
        } else {
            console.log("❌ Failure: Evaluator did not distinguish between quality and generic answers.");
        }

        console.log("\n✅ Case-Study Engine audit complete!");
    } catch (error) {
        console.error("Audit failed:", error);
    }
}

runTestCaseStudyTests();
