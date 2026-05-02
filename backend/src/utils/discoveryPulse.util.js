/**
 * Discovery Pulse Utility (Zero Quota)
 * Performs a public GET request to YouTube results and extracts video IDs.
 */

/**
 * Searches YouTube's public results page and returns the first few video IDs found.
 * This does NOT use the official API and consumes 0 quota units.
 */
const pulseSearch = async (query) => {
    try {
        const searchQuery = encodeURIComponent(query);
        const url = `https://www.youtube.com/results?search_query=${searchQuery}`;
        
        console.log(`[Discovery Pulse] 📡 Pulsing public results for: "${query}"`);
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            }
        });

        if (!response.ok) throw new Error(`Pulse failed with status: ${response.status}`);

        const html = await response.text();
        
        // Use a robust regex to find videoId strings in the initialData JSON bubble
        // Standard pattern in YT's current object structure: "videoId":"[ID]"
        const videoIdRegex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
        const matches = [];
        let match;
        
        while ((match = videoIdRegex.exec(html)) !== null && matches.length < 5) {
            if (!matches.includes(match[1])) {
                matches.push(match[1]);
            }
        }

        console.log(`[Discovery Pulse] ✅ Found ${matches.length} candidates.`);
        return matches;
    } catch (err) {
        console.error("[Discovery Pulse] ❌ Pulse search failed:", err.message);
        return [];
    }
};

module.exports = { pulseSearch };
