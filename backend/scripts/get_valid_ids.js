const mongoose = require('mongoose');
const UserTopicProgress = require('../models/UserTopicProgress');
require('dotenv').config();

async function findProgress() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/digital_twin_learning');
  const p = await UserTopicProgress.findOne().sort({ createdAt: -1 });
  if (p) {
    console.log('--- VALID IDS FOR POSTMAN ---');
    console.log('userId:', p.userId);
    console.log('roadmapId:', p.roadmapId);
    console.log('stepId:', p.stepId);
    console.log('topicId:', p.topicId);
    console.log('---------------------------');
  } else {
    console.log('No topic progress found in DB.');
  }
  process.exit();
}

findProgress();
