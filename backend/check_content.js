const mongoose = require('mongoose');
require('dotenv').config({ path: '.env' });
const Content = require('./models/Content');

async function check() {
  await mongoose.connect(process.env.MONGO_URI);
  const total = await Content.countDocuments();
  const visual = await Content.countDocuments({ contentType: 'visual' });
  const conceptual = await Content.countDocuments({ contentType: 'conceptual' });
  const hands_on = await Content.countDocuments({ contentType: 'hands_on' });
  const video = await Content.countDocuments({ contentType: 'video' });
  
  console.log({ total, visual, conceptual, hands_on, video });
  process.exit(0);
}

check();
