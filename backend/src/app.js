require("dotenv").config({ override: true });
const express = require("express");
const connectDB = require("./config/db");
const User = require("../models/User");
const Topic = require("../models/Topic");
const Content = require("../models/Content");
const Roadmap = require("../models/Roadmap");
const RoadmapStep = require("../models/RoadmapStep");
const UserRoadmap = require("../models/UserRoadmap");
const UserTopicProgress = require("../models/UserTopicProgress");
const UserSession = require("../models/UserSession");

const userRoutes= require("./routes/user.routes");
const authRoutes = require("./routes/auth.routes");
const roadmapRoutes = require("./routes/roadmap.routes")
const topicRoutes = require("./routes/topic.routes")
const contentRoutes = require("./routes/content.routes")
const analyticsRoutes = require("./routes/analytics.routes")
const aiRoutes = require("./routes/ai.routes")


const app = express();
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const bootstrapCollections = async () => {
  try {
    // USER
    await User.create({
      userId: "bootstrap_user",
      role: "LEARNER",
    });

    // TOPIC
    await Topic.create({
      topicId: "bootstrap_topic",
      topicTitle: "Bootstrap Topic",
    });

    // CONTENT
    await Content.create({
      contentId: "bootstrap_content",
      topicId: "bootstrap_topic",
      contentType: "article",
      contentLink: "https://example.com",
    });

    // ROADMAP STEP
    await RoadmapStep.create({
      stepId: "bootstrap_step",
      stepOrder: 1,
      topicIds: ["bootstrap_topic"],
    });

    // ROADMAP
    await Roadmap.create({
      roadmapId: "bootstrap_roadmap",
      title: "Bootstrap Roadmap",
      stepIds: ["bootstrap_step"],
    });

    // USER ROADMAP
    await UserRoadmap.create({
      userId: "bootstrap_user",
      roadmapId: "bootstrap_roadmap",
    });

    // USER TOPIC PROGRESS
    await UserTopicProgress.create({
      userId: "bootstrap_user",
      roadmapId: "bootstrap_roadmap",
      stepId: "bootstrap_step",
      topicId: "bootstrap_topic",
    });

    // USER SESSION
    await UserSession.create({
      sessionId: "bootstrap_session",
      userId: "bootstrap_user",
      sessionStartAt: new Date(),
    });

    console.log("✅ All collections bootstrapped");
  } catch (error) {
    console.error("❌ Bootstrap failed:", error.message);
  }
};

// Connect DB
connectDB();
// bootstrapCollections();

// Middlewares
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.header("Access-Control-Allow-Origin", origin);
    res.header("Vary", "Origin");
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});
app.use(express.json());
app.use("/api/user",userRoutes);
app.use("/api/auth",authRoutes);
app.use("/api/roadmap",roadmapRoutes)
app.use("/api/topic", topicRoutes);
app.use("/api/content", contentRoutes);
app.use("/api/analytics", analyticsRoutes)
app.use("/api/ai", aiRoutes)
app.use("/api/study-buddy", require("./routes/studyBuddy.routes"));
app.use("/api/test" , require("./routes/test.routes"));
app.use("/api/system", require("./routes/systemConfig.routes"));
app.use("/api/vitals", require("./routes/vitals.routes"));


// Health check
app.get("/health", (req, res) => {
  res.json({ status: "Backend running" });
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
