const express = require("express");
const router = express.Router();

const { startTopic,submitTopicResult } = require("../controllers/topic.controller");

router.post("/start", startTopic);
router.post("/result", submitTopicResult);

module.exports = router;
