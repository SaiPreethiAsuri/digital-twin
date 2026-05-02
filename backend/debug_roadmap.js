const mongoose = require("mongoose");
require("dotenv").config();

async function checkRoadmap() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/digital_twin_learning");
  const Roadmap = mongoose.model("Roadmap", new mongoose.Schema({ roadmapId: String, steps: Array }));
  
  const roadmap = await Roadmap.findOne({ roadmapId: "roadmap_1777201755363" });
  console.log("Roadmap Data:", JSON.stringify(roadmap, null, 2));
  
  process.exit(0);
}

checkRoadmap().catch(console.error);
