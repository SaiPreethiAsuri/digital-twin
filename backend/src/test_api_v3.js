const axios = require('axios');
async function test() {
    const roadmapId = 'roadmap_1776045285199';
    const userId = 'bootstrap_user'; // Using bootstrap user for test
    const url = `http://localhost:5000/api/roadmap/${roadmapId}/learning-data?userId=${userId}`;
    
    console.log(`Hitting API: ${url}`);
    try {
        const res = await axios.get(url);
        console.log("Status:", res.status);
        const firstTopic = res.data.steps[0].topics[0];
        console.log(`Topic: ${firstTopic.topicTitle}`);
        console.log(`Contents count: ${firstTopic.contents.length}`);
        if (firstTopic.contents.length > 0) {
            console.log("First Content ID:", firstTopic.contents[0].contentId);
            console.log("First Content Link:", firstTopic.contents[0].contentLink);
        }
    } catch (e) {
        console.error("Fetch failed:", e.message);
        if (e.response) console.error("Response:", e.response.data);
    }
}
test();
