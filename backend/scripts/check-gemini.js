const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

async function checkGemini() {
    if (!GEMINI_API_KEY) {
        console.log("❌ No Gemini API key found in .env");
        return;
    }

    console.log("🔍 Checking available models for your Gemini API key...");
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (!response.ok) {
            console.log(`❌ Error (${response.status}):`, data);
            return;
        }

        console.log("✅ Available Models:");
        const models = data.models || [];
        models.forEach(m => {
            console.log(` - ${m.name} (Supported: ${m.supportedGenerationMethods.join(', ')})`);
        });

        const flashModel = models.find(m => m.name.includes('flash'));
        if (flashModel) {
            console.log(`\n💡 Recommended Model String: ${flashModel.name.split('/').pop()}`);
        } else {
            console.log("\n⚠️ No 'flash' model found in your list. You might need to use a different model string.");
        }
    } catch (err) {
        console.error("❌ Request failed:", err.message);
    }
}

checkGemini();
