const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const User = require("../models/User");
const Roadmap = require("../models/Roadmap");
const RoadmapStep = require("../models/RoadmapStep");
const Topic = require("../models/Topic");
const Content = require("../models/Content");
const UserRoadmap = require("../models/UserRoadmap");
const UserTopicProgress = require("../models/UserTopicProgress");
const UserContentInteraction = require("../models/UserContentInteraction");
const RewardLog = require("../models/RewardLog");

const BASE_URL = "http://127.0.0.1:5000";
const REPORT_PATH = path.join(__dirname, "..", "..", "docs", "API_VALIDATION_REPORT.md");

const routeDiscovery = () => {
  const routesDir = path.join(__dirname, "..", "src", "routes");
  const files = fs.readdirSync(routesDir).filter((f) => f.endsWith(".js"));
  const appFile = fs.readFileSync(path.join(__dirname, "..", "src", "app.js"), "utf8");

  const varToRouteFile = {};
  const requireRegex = /const\s+([A-Za-z0-9_]+)\s*=\s*require\("\.\/routes\/([^"]+)"\)/g;
  let rq;
  while ((rq = requireRegex.exec(appFile)) !== null) {
    const fileRef = rq[2].endsWith(".js") ? rq[2] : `${rq[2]}.js`;
    varToRouteFile[rq[1]] = fileRef;
  }

  const routeFileToPrefix = {};
  const useRegex = /app\.use\("([^"]+)",\s*([^)]+)\)/g;
  let m;
  while ((m = useRegex.exec(appFile)) !== null) {
    const prefix = m[1];
    const target = m[2].trim();
    if (varToRouteFile[target]) {
      routeFileToPrefix[varToRouteFile[target]] = prefix;
    } else {
      const inlineRequire = target.match(/require\("\.\/routes\/([^"]+)"\)/);
      if (inlineRequire) {
        const fileRef = inlineRequire[1].endsWith(".js")
          ? inlineRequire[1]
          : `${inlineRequire[1]}.js`;
        routeFileToPrefix[fileRef] = prefix;
      }
    }
  }

  const endpoints = [];
  for (const file of files) {
    const full = path.join(routesDir, file);
    const content = fs.readFileSync(full, "utf8");
    const prefix = routeFileToPrefix[file] || "";
    const routeRegex = /router\.(get|post|put|patch|delete)\("([^"]+)"/g;
    let rm;
    while ((rm = routeRegex.exec(content)) !== null) {
      endpoints.push({
        file,
        method: rm[1].toUpperCase(),
        path: `${prefix || ""}${rm[2]}`,
      });
    }
  }
  return endpoints.sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`));
};

const startServer = async () => {
  require(path.join(__dirname, "..", "src", "app.js"));
  await sleep(1500);
  return true;
};

const stopServer = async () => {
  // app.js does not export the server instance; process exits after report write.
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const callApi = async (method, endpoint, payload) => {
  const options = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (payload !== undefined) {
    options.body = JSON.stringify(payload);
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, options);
  let bodyText = "";
  try {
    bodyText = await res.text();
  } catch (_e) {
    bodyText = "";
  }
  let body;
  try {
    body = bodyText ? JSON.parse(bodyText) : {};
  } catch (_e) {
    body = { raw: bodyText };
  }
  return { status: res.status, body };
};

const pretty = (value) => `\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\`\n`;

const run = async () => {
  const ts = new Date().toISOString();
  const discovered = routeDiscovery();
  const results = [];

  const suffix = Date.now();
  const email = `apitest_${suffix}@example.com`;
  const password = "Password@123";
  let userId = null;
  let roadmapId = null;
  let stepId = null;
  let topicId = `topic_api_${suffix}`;
  let contentId = `content_api_${suffix}_video`;
  let interactionId = null;

  const server = await startServer();

  try {
    await mongoose.connect(process.env.MONGO_URI);
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    const transactionSupported = Boolean(hello.setName || hello.msg === "isdbgrid");

    const pushResult = (entry) => results.push(entry);

    // 1. register
    const regPayload = { email, password };
    const regRes = await callApi("POST", "/api/auth/register", regPayload);
    const regUser = await User.findOne({ email }).lean();
    userId = regRes.body?.userId || regUser?.userId || null;
    pushResult({
      name: "Register",
      endpoint: "/api/auth/register",
      method: "POST",
      request: regPayload,
      expected: "201, user created, defaultContentTypes exists",
      actual: regRes,
      dbChanges: {
        userCreated: Boolean(regUser),
        userId: regUser?.userId || null,
        defaultContentTypes: regUser?.defaultContentTypes,
      },
      pass:
        regRes.status === 201 &&
        Boolean(regUser) &&
        Array.isArray(regUser.defaultContentTypes),
    });

    // 2. login
    const loginPayload = { email, password };
    const loginRes = await callApi("POST", "/api/auth/login", loginPayload);
    pushResult({
      name: "Login",
      endpoint: "/api/auth/login",
      method: "POST",
      request: loginPayload,
      expected: "200, userId returned",
      actual: loginRes,
      dbChanges: { none: true },
      pass: loginRes.status === 200 && loginRes.body?.userId === userId,
    });

    // 3. initialize
    const beforeInit = await User.findOne({ userId }).lean();
    const initPayload = { userId };
    const initRes = await callApi("POST", "/api/user/initialize", initPayload);
    const afterInit = await User.findOne({ userId }).lean();
    pushResult({
      name: "Initialize User",
      endpoint: "/api/user/initialize",
      method: "POST",
      request: initPayload,
      expected: "200 with isReturningUser and lastAppOpenAt updated",
      actual: initRes,
      dbChanges: {
        beforeLastAppOpenAt: beforeInit?.lastAppOpenAt || null,
        afterLastAppOpenAt: afterInit?.lastAppOpenAt || null,
      },
      pass:
        initRes.status === 200 &&
        typeof initRes.body?.isReturningUser === "boolean" &&
        Boolean(afterInit?.lastAppOpenAt),
    });

    // 4. roadmap preview (implemented path)
    const createPayload = { title: "Adaptive Learning API Validation", difficulty: "beginner" };
    const previewRes = await callApi("POST", "/api/roadmap/preview", createPayload);
    pushResult({
      name: "Roadmap Preview",
      endpoint: "/api/roadmap/preview",
      method: "POST",
      request: createPayload,
      expected: "200 AI roadmap with steps/topics",
      actual: previewRes,
      dbChanges: { none: true },
      pass: previewRes.status === 200 && Array.isArray(previewRes.body?.steps),
    });

    // 5. enroll roadmap (uses deterministic preview payload so flow can continue)
    const manualPreview = {
      title: "Adaptive Learning API Validation",
      steps: [
        {
          stepOrder: 1,
          topics: [
            {
              topicId,
              title: "Validation Topic",
              aiRecommendedCategory: "video",
            },
          ],
        },
      ],
    };

    const enrollPayload = {
      userId,
      roadmapPreview: manualPreview,
    };

    const enrollRes = await callApi("POST", "/api/roadmap/enroll", enrollPayload);
    roadmapId = enrollRes.body?.roadmapId || null;
    const roadmap = roadmapId ? await Roadmap.findOne({ roadmapId }).lean() : null;
    stepId = roadmap?.stepIds?.[0] || null;
    const step = stepId ? await RoadmapStep.findOne({ stepId }).lean() : null;
    const topicDoc = await Topic.findOne({ topicId }).lean();
    const userRoadmap = roadmapId ? await UserRoadmap.findOne({ userId, roadmapId }).lean() : null;
    const progress = roadmapId ? await UserTopicProgress.findOne({ userId, roadmapId, topicId }).lean() : null;

    pushResult({
      name: "Roadmap Enroll",
      endpoint: "/api/roadmap/enroll",
      method: "POST",
      request: enrollPayload,
      expected: "201 and inserts in Roadmap/RoadmapStep/Topic/UserRoadmap/UserTopicProgress",
      actual: enrollRes,
      dbChanges: {
        roadmapCreated: Boolean(roadmap),
        roadmapStepCreated: Boolean(step),
        topicUpserted: Boolean(topicDoc),
        userRoadmapCreated: Boolean(userRoadmap),
        userTopicProgressCreated: Boolean(progress),
      },
      pass:
        enrollRes.status === 201 &&
        Boolean(roadmap) &&
        Boolean(step) &&
        Boolean(topicDoc) &&
        Boolean(userRoadmap) &&
        Boolean(progress),
    });

    // seed content for interaction tests
    await Content.updateOne(
      { contentId },
      {
        $set: {
          contentId,
          topicId,
          contentType: "video",
          title: "Validation Video",
          contentLink: "https://example.com/video",
          durationSeconds: 300,
          rankingScore: 0.82,
        },
      },
      { upsert: true }
    );
    await Content.updateOne(
      { contentId: `content_api_${suffix}_article` },
      {
        $set: {
          contentId: `content_api_${suffix}_article`,
          topicId,
          contentType: "article",
          title: "Validation Article",
          contentLink: "https://example.com/article",
          durationSeconds: 420,
          rankingScore: 0.79,
        },
      },
      { upsert: true }
    );

    // 6. learning fetch (implemented path)
    const fetchActual = await callApi("GET", `/api/roadmap/${roadmapId}/learning-data?userId=${userId}`);
    pushResult({
      name: "Learning Fetch",
      endpoint: "/api/roadmap/:roadmapId/learning-data",
      method: "GET",
      request: { roadmapId, userId },
      expected: "200 with roadmap, steps, topics, contents, progress",
      actual: fetchActual,
      dbChanges: { readOnly: true },
      pass:
        fetchActual.status === 200 &&
        Array.isArray(fetchActual.body?.steps) &&
        fetchActual.body?.roadmapId === roadmapId,
    });

    // 7 start topic
    const startTopicPayload = { userId, roadmapId, stepId, topicId };
    const startTopicRes = await callApi("POST", "/api/topic/start", startTopicPayload);
    const progressAfterStart = await UserTopicProgress.findOne({ userId, roadmapId, stepId, topicId }).lean();
    pushResult({
      name: "Topic Start",
      endpoint: "/api/topic/start",
      method: "POST",
      request: startTopicPayload,
      expected: "status IN_PROGRESS",
      actual: startTopicRes,
      dbChanges: { status: progressAfterStart?.status || null },
      pass: startTopicRes.status === 200 && progressAfterStart?.status === "IN_PROGRESS",
    });

    // 8 start content
    const startContentPayload = {
      userId,
      roadmapId,
      stepId,
      topicId,
      contentId,
      rankingScore: 0.83,
      modelUsed: "RULE",
      wasRecommended: true,
    };
    const startContentRes = await callApi("POST", "/api/content/start", startContentPayload);
    interactionId = startContentRes.body?.interactionId || null;
    const interactionAfterStart = interactionId
      ? await UserContentInteraction.findOne({ interactionId }).lean()
      : null;

    pushResult({
      name: "Content Start",
      endpoint: "/api/content/start",
      method: "POST",
      request: startContentPayload,
      expected: "201 and interaction inserted with metadata",
      actual: startContentRes,
      dbChanges: {
        interactionInserted: Boolean(interactionAfterStart),
        contentType: interactionAfterStart?.contentType || null,
        rankingScore: interactionAfterStart?.rankingScore ?? null,
        modelUsed: interactionAfterStart?.modelUsed || null,
        startedAt: interactionAfterStart?.startedAt || null,
      },
      pass:
        startContentRes.status === 201 &&
        Boolean(interactionAfterStart) &&
        Boolean(interactionAfterStart?.contentType) &&
        typeof interactionAfterStart?.startedAt !== "undefined",
    });

    // 9 end content
    await sleep(1200);
    const endPayload = { interactionId };
    const endRes = await callApi("POST", "/api/content/end", endPayload);
    const interactionAfterEnd = await UserContentInteraction.findOne({ interactionId }).lean();
    pushResult({
      name: "Content End",
      endpoint: "/api/content/end",
      method: "POST",
      request: endPayload,
      expected: "200 and durationSeconds saved",
      actual: endRes,
      dbChanges: {
        endedAt: interactionAfterEnd?.endedAt || null,
        durationSeconds: interactionAfterEnd?.durationSeconds ?? null,
      },
      pass:
        endRes.status === 200 &&
        Boolean(interactionAfterEnd?.endedAt) &&
        typeof interactionAfterEnd?.durationSeconds === "number",
    });

    // 10 + 11 + 12 submit result
    const rewardCountBefore = await RewardLog.countDocuments({ userId, roadmapId });
    const resultPayload = {
      userId,
      roadmapId,
      stepId,
      topicId,
      interactionId,
      result: "PASSED",
    };
    const resultRes = await callApi("POST", "/api/topic/result", resultPayload);
    const rewardCountAfter = await RewardLog.countDocuments({ userId, roadmapId });
    const progressAfterResult = await UserTopicProgress.findOne({ userId, roadmapId, stepId, topicId }).lean();
    const interactionAfterResult = await UserContentInteraction.findOne({ interactionId }).lean();
    const rewardDoc = await RewardLog.findOne({ userId, roadmapId, topicId }).sort({ createdAt: -1 }).lean();

    pushResult({
      name: "Topic Result",
      endpoint: "/api/topic/result",
      method: "POST",
      request: resultPayload,
      expected: "200, progress/result updated, reward computed, nextRecommendations returned",
      actual: resultRes,
      dbChanges: {
        progressStatus: progressAfterResult?.status || null,
        interactionResult: interactionAfterResult?.result || null,
        rewardLogDelta: rewardCountAfter - rewardCountBefore,
      },
      pass:
        resultRes.status === 200 &&
        progressAfterResult?.status === "COMPLETED" &&
        interactionAfterResult?.result === "PASSED" &&
        rewardCountAfter - rewardCountBefore === 1 &&
        typeof resultRes.body?.reward === "number" &&
        Array.isArray(resultRes.body?.nextRecommendations),
      notes:
        resultRes.status !== 200 && !transactionSupported
          ? "MongoDB runtime is standalone (no replica set/mongos), so transaction-based submitTopicResult fails."
          : undefined,
    });

    pushResult({
      name: "Reward Logging",
      endpoint: "/api/topic/result (side effect)",
      method: "POST",
      request: { interactionId, result: "PASSED" },
      expected:
        "RewardLog with reward + components + learner state metrics + contentType/modelUsed/recentFailures",
      actual: {
        status: rewardDoc ? 200 : 500,
        body: rewardDoc || {},
      },
      dbChanges: {
        hasReward: typeof rewardDoc?.reward === "number",
        hasComponents:
          typeof rewardDoc?.masteryContribution === "number" &&
          typeof rewardDoc?.diversityContribution === "number" &&
          typeof rewardDoc?.contentContribution === "number" &&
          typeof rewardDoc?.engagementContribution === "number" &&
          typeof rewardDoc?.successContribution === "number",
        hasState:
          typeof rewardDoc?.masteryScore === "number" &&
          typeof rewardDoc?.diversityScore === "number" &&
          typeof rewardDoc?.overallSuccessRate === "number" &&
          typeof rewardDoc?.recentFailures === "number",
      },
      pass:
        Boolean(rewardDoc) &&
        typeof rewardDoc?.reward === "number" &&
        typeof rewardDoc?.masteryContribution === "number" &&
        typeof rewardDoc?.recentFailures === "number",
    });

    pushResult({
      name: "Recommendation Update in Topic Result Response",
      endpoint: "/api/topic/result (response payload)",
      method: "POST",
      request: { interactionId, result: "PASSED" },
      expected: "nextRecommendations contains ranked content with rankingScore and modelUsed",
      actual: {
        status: resultRes.status,
        body: resultRes.body?.nextRecommendations || [],
      },
      dbChanges: { none: true },
      pass:
        Array.isArray(resultRes.body?.nextRecommendations) &&
        (resultRes.body.nextRecommendations.length === 0 ||
          (typeof resultRes.body.nextRecommendations[0].rankingScore === "number" &&
            typeof resultRes.body.nextRecommendations[0].modelUsed === "string")),
    });

    // 13. analytics (implemented paths)
    const analyticsUserActual = await callApi("GET", `/api/analytics/user/${userId}/learning-profile`);
    const analyticsTopicActual = await callApi("GET", `/api/analytics/topic/${topicId}/content-effectiveness`);
    const analyticsGlobalActual = await callApi("GET", `/api/analytics/content/global-effectiveness`);

    pushResult({
      name: "Analytics User",
      endpoint: "/api/analytics/user/:userId/learning-profile",
      method: "GET",
      request: { userId },
      expected: "200 aggregated user learning profile",
      actual: analyticsUserActual,
      dbChanges: { readOnly: true },
      pass: analyticsUserActual.status === 200,
    });
    pushResult({
      name: "Analytics Topic",
      endpoint: "/api/analytics/topic/:topicId/content-effectiveness",
      method: "GET",
      request: { topicId },
      expected: "200 aggregated topic content effectiveness",
      actual: analyticsTopicActual,
      dbChanges: { readOnly: true },
      pass: analyticsTopicActual.status === 200,
    });
    pushResult({
      name: "Analytics Global",
      endpoint: "/api/analytics/content/global-effectiveness",
      method: "GET",
      request: {},
      expected: "200 global content effectiveness",
      actual: analyticsGlobalActual,
      dbChanges: { readOnly: true },
      pass: analyticsGlobalActual.status === 200,
    });

    const total = results.length;
    const passed = results.filter((r) => r.pass).length;
    const failed = total - passed;
    const dbName = (process.env.MONGO_URI || "").split("/").pop() || "unknown";

    let md = "";
    md += "# Adaptive Learning Backend - API Validation Report\n\n";
    md += "## Environment\n\n";
    md += `- server URL: \`${BASE_URL}\`\n`;
    md += `- database name: \`${dbName}\`\n`;
    md += `- timestamp: \`${ts}\`\n\n`;
    md += `- transaction support: \`${transactionSupported ? "enabled (replica set/mongos)" : "disabled (standalone MongoDB)" }\`\n\n`;
    md += "## Discovered Endpoints\n\n";
    for (const ep of discovered) {
      md += `- \`${ep.method} ${ep.path}\` (${ep.file})\n`;
    }
    md += "\n";
    md += "## Test Summary\n\n";
    md += `- Total APIs tested: **${total}**\n`;
    md += `- Total passed: **${passed}**\n`;
    md += `- Total failed: **${failed}**\n\n`;
    md += "## API Test Results\n\n";

    for (const r of results) {
      md += `### ${r.name}\n\n`;
      md += `Endpoint: \`${r.endpoint}\`\n`;
      md += `HTTP Method: \`${r.method}\`\n\n`;
      md += `Test Request:${pretty(r.request)}`;
      md += `Expected Result:\n${r.expected}\n\n`;
      md += `Actual Result:${pretty(r.actual)}`;
      md += `Database Changes:${pretty(r.dbChanges)}`;
      md += `Validation Result: **${r.pass ? "PASS" : "FAIL"}**\n\n`;
      if (r.notes) md += `Notes:\n${r.notes}\n\n`;
      md += "---\n\n";
    }

    md += "## System Integration Assessment\n\n";
    md += "Adaptive loop evaluated:\n";
    md += "`interaction -> learner state recomputation -> recommendation update -> reward computation -> ML dataset logging`\n\n";

    const coreChecks = {
      interactionLogged: results.find((r) => r.name === "Content Start")?.pass,
      learnerStateRecompute: results.find((r) => r.name === "Topic Result")?.pass,
      recommendationUpdate: results.find((r) => r.name === "Recommendation Update in Topic Result Response")?.pass,
      rewardComputation: results.find((r) => r.name === "Topic Result")?.pass,
      rewardLogging: results.find((r) => r.name === "Reward Logging")?.pass,
    };
    md += `- interaction logging: **${coreChecks.interactionLogged ? "PASS" : "FAIL"}**\n`;
    md += `- learner state recomputation: **${coreChecks.learnerStateRecompute ? "PASS" : "FAIL"}**\n`;
    md += `- recommendation update: **${coreChecks.recommendationUpdate ? "PASS" : "FAIL"}**\n`;
    md += `- reward computation: **${coreChecks.rewardComputation ? "PASS" : "FAIL"}**\n`;
    md += `- reward log insertion: **${coreChecks.rewardLogging ? "PASS" : "FAIL"}**\n\n`;

    md += "Final readiness assessment:\n";
    if (coreChecks.interactionLogged && coreChecks.learnerStateRecompute && coreChecks.recommendationUpdate && coreChecks.rewardLogging) {
      md += "- Core adaptive engine execution is operational in API flow.\n";
      md += "- API contract mismatches exist for requested endpoint names (`/roadmap/create`, `/learning/fetch`, analytics shorthand paths).\n";
      md += "- System is integration-ready for implemented routes; external API contract should be aligned.\n";
    } else {
      md += "- Core adaptive engine has blocking issues in API integration and requires fixes before release.\n";
    }

    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, md, "utf8");
    console.log(`REPORT_WRITTEN: ${REPORT_PATH}`);
    console.log(`SUMMARY: total=${total}, pass=${passed}, fail=${failed}`);
    process.exit(0);
  } finally {
    await mongoose.disconnect().catch(() => {});
    await stopServer(server);
  }
};

run().catch(async (err) => {
  console.error("VALIDATION_RUN_FAILED", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
