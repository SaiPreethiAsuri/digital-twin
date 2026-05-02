
const mongoose = require('mongoose');
const Topic = require('./models/Topic');
require('dotenv').config();

async function checkTopics() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        const count = await Topic.countDocuments({ aiSearchQuery: { $exists: true, $ne: null } });
        console.log(`Topics with aiSearchQuery: ${count}`);
        
        const total = await Topic.countDocuments({});
        console.log(`Total topics: ${total}`);

        if (count > 0) {
            const examples = await Topic.find({ aiSearchQuery: { $exists: true, $ne: null } }).select('topicTitle aiSearchQuery').limit(3).lean();
            console.log('Examples of aiSearchQuery:');
            console.log(JSON.stringify(examples, null, 2));
        }

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkTopics();
