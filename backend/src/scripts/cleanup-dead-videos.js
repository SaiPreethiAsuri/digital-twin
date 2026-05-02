const mongoose = require("mongoose");
const Content = require("../../models/Content");
const dotenv = require("dotenv");
const path = require("path");

// Load ENV
dotenv.config({ path: path.join(__dirname, "../../.env") });

/**
 * Health Check Helper (Matches mockContent.service.js)
 */
const verifyStatus = async (videoId) => {
    try {
        const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
        const response = await fetch(url);
        if (response.status === 200) {
            const data = await response.json();
            return !!data.html; // Must be embeddable
        }
        return false;
    } catch (err) {
        return false;
    }
};

async function runCleanup() {
    console.log("--- 🧹 DATABASE SANITIZATION STARTING ---");
    
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Connected to MongoDB.");

        const allContent = await Content.find({});
        console.log(`Scanning ${allContent.length} records...`);

        let deletedCount = 0;
        let legacyCount = 0;

        for (const record of allContent) {
            // 1. Check for legacy format (yt_ prefix)
            if (record.contentId.startsWith("yt_")) {
                console.log(`[Purge] 🗑️ Removing legacy record: ${record.contentId}`);
                await Content.deleteOne({ _id: record._id });
                legacyCount++;
                continue;
            }

            // 2. Perform Live Health Check for mocks/discovered videos
            if (record.isMock || record.contentId.startsWith("smart_")) {
                const videoId = record.videoId || record.contentId.split("_")[1];
                const isLive = await verifyStatus(videoId);
                
                if (!isLive) {
                    console.log(`[Purge] 🚫 Deleted dead/restricted video: ${record.title} (${videoId})`);
                    await Content.deleteOne({ _id: record._id });
                    deletedCount++;
                }
            }
        }

        console.log(`--- ✅ CLEANUP COMPLETE ---`);
        console.log(`Legacy Purged: ${legacyCount}`);
        console.log(`Dead Links Purged: ${deletedCount}`);
        
    } catch (err) {
        console.error("Cleanup failed:", err.message);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
}

runCleanup();
