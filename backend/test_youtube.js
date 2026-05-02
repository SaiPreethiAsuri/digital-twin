require('dotenv').config({ path: '.env' });
const { searchYouTubeOptimized } = require('./src/services/youtube.service');

async function runTest(topic) {

    console.log(`\n🔍 [Diagnostic] Testing YouTube Discovery Precision for: "${topic}"`);
    console.log("------------------------------------------------------------");

    const styles = ["visual", "conceptual", "hands_on"];
    const usedIds = new Set();

    for (const style of styles) {
        process.stdout.write(`📡 Fetching ${style.padEnd(12)}... `);
        try {
            const results = await searchYouTubeOptimized(topic, style, "Admin Diagnostic");
            
            // Find first unique
            const unique = results.find(v => !usedIds.has(v.videoId));
            
            if (unique) {
                usedIds.add(unique.videoId);
                console.log(`✅ FOUND: [${unique.videoId}] ${unique.title.substring(0, 50)}...`);
            } else {
                const ids = results.map(v => v.videoId).join(', ');
                console.log(`❌ FAILED: No unique content (IDs found: ${ids})`);
            }

        } catch (err) {
            console.log(`💥 ERROR: ${err.message}`);
        }
    }

    console.log("------------------------------------------------------------");
    console.log(`📊 Diversity Score: ${usedIds.size}/${styles.length} unique styles found.`);
    process.exit(0);
}

const targetTopic = process.argv[2] || "Docker Networking";
runTest(targetTopic);
