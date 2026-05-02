const mongoose = require("mongoose");
require("dotenv").config();

async function checkInteractions() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
  const UserContentInteraction = mongoose.model("UserContentInteraction", new mongoose.Schema({ interactionId: String, topicId: String, userId: String }));
  
  const total = await UserContentInteraction.countDocuments();
  console.log(`Total Interactions: ${total}`);
  
  const last5 = await UserContentInteraction.find().sort({ createdAt: -1 }).limit(5);
  console.log("Last 5 Interactions:", JSON.stringify(last5, null, 2));
  
  process.exit(0);
}

checkInteractions().catch(console.error);
