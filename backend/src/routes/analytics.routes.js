const express = require("express");
const router = express.Router();

const {
  getTopicContentEffectiveness,
  getUserLearningProfile,
  getTopicDifficulty,
  getGlobalContentEffectiveness
} = require("../controllers/analytics.controller");

router.get(
  "/topic/:topicId/content-effectiveness",
  getTopicContentEffectiveness
);
router.get("/user/:userId/learning-profile", getUserLearningProfile)
router.get("/topic/:topicId/difficulty" , getTopicDifficulty)
router.get("/content/global-effectiveness", getGlobalContentEffectiveness)

module.exports = router;
