const mongoose = require("mongoose");
require("dotenv").config();
const UserContentInteraction = require("./models/UserContentInteraction");

async function probe() {
    await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
    const userId = "user_1775988885264";
    const all = await UserContentInteraction.find({ userId });
    console.log(`Probe for ${userId}: found ${all.length} interactions.`);
    all.forEach(i => console.log(` - ID: ${i._id}, Result: ${i.result}, Created: ${i.createdAt}`));
    process.exit(0);
}
probe();
