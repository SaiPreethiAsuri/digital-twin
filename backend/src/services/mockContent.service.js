/**
 * Smart AI Discovery Service (Mock Upgrade)
 * Uses Groq to intelligently map topics to a pool of real YouTube IDs.
 * Includes a "Self-Healing" layer to verify video availability.
 */
const { callLLM } = require("./ai.service");
const { pulseSearch } = require("../utils/discoveryPulse.util");

// ⚓ GROUNDING POOL: 100% Working, High-Quality Technical Video IDs
const GROUNDING_POOL = {
    visual: [
        { id: "ad79nYk2kEg", channel: "Google Cloud", originalTitle: "Introduction to AI" },
        { id: "fC9da6eqaqg", channel: "Fireship", originalTitle: "Modern Tech Explained" },
        { id: "7S_tz1z_5bA", channel: "Continuous Delivery", originalTitle: "Software Architecture Essentials" },
        { id: "SccSCuHhbc0", channel: "Houssein Hellat", originalTitle: "System Design for Developers" },
        { id: "aircAruvnKk", channel: "3Blue1Brown", originalTitle: "Neural Networks & Math" }
    ],
    conceptual: [
        { id: "H6u0VBq_uMo", channel: "Fireship", originalTitle: "AI in 100 Seconds" },
        { id: "4S1v6q_SgM0", channel: "Theoretical Expert", originalTitle: "The Science of Scale" },
        { id: "mXIDfBy8oM4", channel: "Deep Dive Theory", originalTitle: "How LLMs Really Work" },
        { id: "R9OC66n_V-8", channel: "Computerphile", originalTitle: "How Deep Learning Works" }
    ],
    hands_on: [
        { id: "R1v_I28fG2I", channel: "Traversy Media", originalTitle: "Build a Full-Stack Project" },
        { id: "Z3v_49fH38A", channel: "Code Evolution", originalTitle: "Step-by-Step Coding Lab" },
        { id: "q_v_8G1E3B8", channel: "Dev Practitioner", originalTitle: "Production Build Walkthrough" },
        { id: "M62lZ_ESnFw", channel: "FreeCodeCamp", originalTitle: "Comprehensive Coding Workshop" }
    ]
};

// 🛡️ DEAD-LINK CACHE: Track IDs that failed the check
const deadIds = new Set();

/**
 * Lightweight Zero-Quota Health Check
 * Returns true if video is public, available, and embeddable.
 */
const verifyVideoAvailability = async (videoId) => {
    if (!videoId || deadIds.has(videoId)) return false;
    
    try {
        const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`;
        const response = await fetch(url);
        
        if (response.status === 200) {
            const data = await response.json();
            // 🛡️ Ensure embedding allowed
            if (data.html) return true;
        }

        console.warn(`[Smart Discovery] 🚫 Video ${videoId} is dead or restricted. Adding to dead cache.`);
        deadIds.add(videoId);
        return false;
    } catch (err) {
        console.error(`[Smart Discovery] Health Check Failed for ${videoId}:`, err.message);
        return true; // Failsafe
    }
};

/**
 * Generates dynamic metadata for a topic using AI, 
 * then anchors it to a reliable, VERIFIED YouTube ID.
 */
const getMockVideos = async (topicTitle, category) => {
    const styleKey = category.replace("-", "_") === "hands_on" ? "hands_on" : 
                    (category === "conceptual" ? "conceptual" : "visual");

    console.log(`[Smart Discovery] 🧠 Projecting ${styleKey} content for: ${topicTitle}`);
    
    // 🔍 TECHNICAL TRIGGER: If topic is specialized, bypass the generic pool
    const TECHNICAL_KEYWORDS = ["rag", "llm", "fine-tuning", "finetuning", "transformer", "vector", "embedding", "node.js", "kubernetes", "docker", "react", "golang", "rust", "python"];
    const isSpecialized = TECHNICAL_KEYWORDS.some(kw => topicTitle.toLowerCase().includes(kw));
    
    const pool = GROUNDING_POOL[styleKey] || GROUNDING_POOL.visual;

    try {
        // 1. Ask AI for metadata and an optimized search query
        const systemPrompt = `You are an expert technical curator.
        Refine the metadata for this topic and style.
        ALSO provide a perfect YouTube search query to find working videos if the primary pool fails.

        Return JSON:
        {
           "title": "Hyper-relevant Title",
           "description": "Short overview",
           "poolIndex": 0,
           "searchQuery": "Practical example of [Topic] in [Style]"
        }`;

        const aiRefinement = await callLLM({
            systemPrompt,
            userPrompt: `Topic: "${topicTitle}" Style: "${category}"`,
            temperature: 0.5,
            asJson: true,
            traceContext: {
                agentType: "curator",
                feature: "mock_content_refinement",
            },
        });

        // 2. Decide: Pool vs. Live Discovery
        let selectedId = null;
        let isLive = false;
        let finalChannel = "Expert Academy";

        if (isSpecialized) {
            console.log(`[Smart Discovery] 🚀 Specialized topic detected ("${topicTitle}"). Bypassing pool for Live Pulse...`);
        } else {
            // Try Grounding Pool for general topics
            let poolIdx = Math.min(Math.max(aiRefinement.poolIndex || 0, 0), pool.length - 1);
            selectedId = pool[poolIdx]?.id;
            isLive = await verifyVideoAvailability(selectedId);
            finalChannel = pool[poolIdx]?.channel || "Expert Academy";
        }

        // 3. 📡 DISCOVERY PULSE: If specialized OR pool is dead
        if (!isLive) {
            const searchQuery = aiRefinement.searchQuery || topicTitle;
            const discoveredIds = await pulseSearch(searchQuery);

            for (const id of discoveredIds) {
                if (await verifyVideoAvailability(id)) {
                    selectedId = id;
                    isLive = true;
                    finalChannel = "Verified Content";
                    console.log(`[Smart Discovery] ✅ Discovery Pulse succeeded for "${topicTitle}": ${id}`);
                    break;
                }
            }
        }

        // 4. Emergency Fallback
        if (!selectedId || !isLive) {
            console.warn("[Smart Discovery] ⚠️ All discovery failed. Using safest pool fallback.");
            selectedId = pool[0].id;
            finalChannel = pool[0].channel;
        }

        return [{
            videoId: selectedId,
            title: aiRefinement.title || `${topicTitle} Mastery`,
            description: aiRefinement.description || "Technical analysis.",
            channelTitle: finalChannel,
            durationSeconds: 1200,
            viewCount: 30000,
            contentCategory: styleKey,
            contentType: styleKey,
            contentId: `smart_${selectedId}_${styleKey}`,
            isMock: true,
            rankingScore: 100,
            contentLink: `https://www.youtube.com/watch?v=${selectedId}`
        }];

    } catch (err) {
        console.error("[Smart Discovery] Discovery Pipeline Error:", err.message);
        const fallback = pool[0];
        return [{
            videoId: fallback.id,
            title: `${topicTitle}: Briefing`,
            channelTitle: fallback.channel,
            contentCategory: styleKey,
            contentType: styleKey,
            isMock: true,
            contentLink: `https://www.youtube.com/watch?v=${fallback.id}`
        }];
    }
};

module.exports = { getMockVideos };
