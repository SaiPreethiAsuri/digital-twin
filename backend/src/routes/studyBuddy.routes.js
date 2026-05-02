const express = require("express");
const router = express.Router();
const { startSession, sendResponse, chat } = require("../controllers/studyBuddy.controller");

router.post("/start", startSession);
router.post("/respond", sendResponse);
router.post("/chat", chat);

module.exports = router;
