require("dotenv").config({ override: true });
const { searchYouTubeOptimized } = require("./services/youtube.service");
const fs = require("fs");

async function runDiagnostic() {
    console.log("Starting FINAL YouTube Diagnostic (No DB)...");
    
    try {
        const topic = "What is Prompt Engineering";
        const category = "conceptual";
        const roadmapTitle = "Prompt Engineering Fundamentals";
        
        console.log(`Testing search for: ${topic}`);
        // We pass NULL for topicId to bypass the DB lookup in searchYouTubeOptimized
        const results = await searchYouTubeOptimized(topic, category, roadmapTitle, null, "test_roadmap_id");
        
        console.log(`Results found: ${results.length}`);
        
        const output = {
            timestamp: new Date().toISOString(),
            topic,
            results: results
        };
        
        fs.writeFileSync("./yt_debug_out.json", JSON.stringify(output, null, 2));
        console.log("✅ Diagnostic complete. See yt_debug_out.json");
        process.exit(0);
    } catch (err) {
        console.error("❌ Diagnostic failed:", err);
        process.exit(1);
    }
}

runDiagnostic();
