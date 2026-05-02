const express = require("express");
const router = express.Router();

const {
  studyBuddyChat,
  generateRoadmap,
  getRoadmapsByUser,
} = require("../controllers/ai.controller");

router.post("/study-buddy/chat", studyBuddyChat);
router.post("/roadmap/generate", generateRoadmap);
router.get("/roadmap/:userId", getRoadmapsByUser);

module.exports = router;
