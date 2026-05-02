const express = require("express");
const router = express.Router();

const {
  initializeUser,
  getProfile,
  updatePreference,
  updateProgress,
  resumeUser,
  getUserAnalytics,
  getUserHistory,
  pivotTopicContent
} = require("../controllers/user.controller");

router.post("/initialize", initializeUser);
router.post("/preference", updatePreference);
router.post("/progress", updateProgress);
router.post("/pivot", pivotTopicContent);
router.get("/profile", getProfile);
router.get("/resume", resumeUser);
router.get("/analytics", getUserAnalytics);
router.get("/history", getUserHistory);

module.exports = router;
