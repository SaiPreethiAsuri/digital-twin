
const axios = require('axios');
const dotenv = require('dotenv');
dotenv.config();

async function listModels() {
    const key = process.env.GEMINI_API_KEY;
    try {
        const res = await axios.get(`https://generativelanguage.googleapis.com/v1/models?key=${key}`);
        console.log("--- Available Models ---");
        if (res.data.models) {
            res.data.models.forEach(m => console.log(m.name));
        } else {
            console.log(JSON.stringify(res.data, null, 2));
        }
    } catch (e) {
        console.error(e.response?.data || e.message);
    }
}

listModels();
