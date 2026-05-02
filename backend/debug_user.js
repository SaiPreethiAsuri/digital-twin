const mongoose = require("mongoose");
require("dotenv").config();

async function checkUser() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
  const User = mongoose.model("User", new mongoose.Schema({ userId: String, defaultContentTypes: [String] }));
  
  const user = await User.findOne({ userId: "user_1775988885264" });
  console.log("User Config:", JSON.stringify(user, null, 2));
  
  process.exit(0);
}

checkUser().catch(console.error);
