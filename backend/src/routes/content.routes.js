const express = require("express");
const router = express.Router();

const { startContent, endContent, refreshTopicContent } = require("../controllers/content.controller");

router.post("/start", startContent);
router.post("/end", endContent);
router.post("/refresh/:topicId", refreshTopicContent);

module.exports = router;
