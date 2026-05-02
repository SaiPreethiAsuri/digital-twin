const express = require("express");
const router = express.Router();

const {
  enrollRoadmap,
  previewRoadmap,
  fetchLearningData,
  getUserRoadmaps,
  unenrollRoadmap
} = require("../controllers/roadmap.controller");

router.post("/preview", previewRoadmap);
router.post("/enroll", enrollRoadmap);
router.get("/user/enrolled", getUserRoadmaps);
router.get("/:roadmapId/learning-data", fetchLearningData);
router.post("/unenroll", unenrollRoadmap);

module.exports = router;
