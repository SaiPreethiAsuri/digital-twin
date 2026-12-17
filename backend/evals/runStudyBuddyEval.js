const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), override: true });

const {
  generateScenarioQuestionWithMeta,
  evaluateResponseWithMeta,
  chatWithBuddyWithMeta,
} = require("../src/services/aiStudyBuddy.service");
const { judgeScenarioQuestion, judgeChatTurn } = require("./judges/studyBuddyJudge");

const DATASETS_DIR = path.join(__dirname, "datasets");
const REPORTS_DIR = path.join(__dirname, "reports");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const parseArgs = () => {
  const args = process.argv.slice(2);
  const opts = { judgeMode: "gemini-lite", delayMs: 800 };
  for (const arg of args) {
    if (arg.startsWith("--judge=")) opts.judgeMode = arg.split("=")[1];
    if (arg.startsWith("--delay=")) opts.delayMs = Number(arg.split("=")[1]);
  }
  return opts;
};

const main = async () => {
  const opts = parseArgs();
  const dataset = JSON.parse(
    fs.readFileSync(path.join(DATASETS_DIR, "studyBuddy.cases.json"), "utf8")
  );

  console.log("=== Digital Twin: Agentic Study Buddy Evals ===");

  // 1. Scenario Generation (Step-Level + Video/Transcript Tool Calling)
  const scenarioResults = [];
  for (const c of dataset.scenarioCases) {
    console.log(`\n[Scenario] ${c.id} (Step ${c.stepOrder} -> ${c.expectedStepLevel})...`);
    const out = await generateScenarioQuestionWithMeta({
      userId: "eval_buddy",
      roadmapId: "eval_rm",
      topicId: c.topicId,
      topicTitle: c.topicTitle,
      roadmapTitle: c.roadmapTitle,
      contentType: c.contentType,
      videoId: c.videoId,
      stepOrder: c.stepOrder,
      totalSteps: c.totalSteps,
      stepLevel: c.expectedStepLevel,
      masteryLevel: c.masteryLevel,
      confusionLevel: c.confusionLevel,
      traceContext: { skipTracing: true },
    });

    const toolsUsed = (out.meta?.toolTrace || []).map((t) => t.toolName);
    const toolCalledOk = c.expectToolCalled ? toolsUsed.includes(c.expectToolCalled) : true;
    const transcriptOk = c.expectTranscriptUsed ? out.transcriptUsed === true : true;
    const detOk =
      Boolean(out.meta?.isAgentic) &&
      out.stepLevel === c.expectedStepLevel &&
      Boolean(out.question) &&
      Boolean(out.context) &&
      toolCalledOk &&
      transcriptOk;

    if (opts.delayMs > 0) await sleep(opts.delayMs);
    const judged = await judgeScenarioQuestion({ testCase: c, output: out, judgeMode: opts.judgeMode });
    const passed = detOk && judged.verdict === "PASS";

    scenarioResults.push({
      id: c.id,
      stepLevel: out.stepLevel,
      videoId: out.videoId,
      transcriptUsed: out.transcriptUsed,
      toolsUsed,
      detOk,
      judge: judged,
      passed,
    });
    console.log(
      `  -> tools=[${toolsUsed.join(", ")}] transcriptUsed=${out.transcriptUsed} det=${detOk} judge=${judged.verdict} (${judged.overallScore}) => ${passed ? "PASS" : "FAIL"}`
    );
    if (opts.delayMs > 0) await sleep(opts.delayMs);
  }

  // 2. Context + Transcript Grounded Answer Grading (Positive + Negative)
  const gradingResults = [];
  for (const c of dataset.gradingCases) {
    console.log(`\n[Grading] ${c.id} (${c.polarity}, expectedPass=${c.expectedPass})...`);
    const out = await evaluateResponseWithMeta({
      userId: "eval_buddy",
      roadmapId: "eval_rm",
      topicId: c.topicTitle,
      topicTitle: c.topicTitle,
      roadmapTitle: c.roadmapTitle,
      stepOrder: c.stepOrder,
      totalSteps: 6,
      stepLevel: c.stepLevel,
      videoId: c.videoId,
      context: c.context,
      question: c.question,
      userResponse: c.userResponse,
      traceContext: { skipTracing: true },
    });

    const toolsUsed = (out.meta?.toolTrace || []).map((t) => t.toolName);
    const actualPass = out.score >= 0.7;
    const scoreInRange = out.score >= c.minScore && out.score <= c.maxScore;
    const statusOk = out.status === c.expectedStatus;
    const toolOk = toolsUsed.includes("get_youtube_transcript");
    const passed =
      Boolean(out.meta?.isAgentic) &&
      actualPass === c.expectedPass &&
      scoreInRange &&
      statusOk &&
      toolOk &&
      out.transcriptUsed === true;

    gradingResults.push({
      id: c.id,
      polarity: c.polarity,
      score: out.score,
      expectedRange: [c.minScore, c.maxScore],
      actualPass,
      expectedPass: c.expectedPass,
      status: out.status,
      transcriptUsed: out.transcriptUsed,
      toolsUsed,
      transcriptEvidence: out.transcriptEvidence,
      passed,
    });
    console.log(
      `  -> score=${out.score} status=${out.status} tools=[${toolsUsed.join(", ")}] transcriptUsed=${out.transcriptUsed} => ${passed ? "PASS" : "FAIL"}`
    );
    if (opts.delayMs > 0) await sleep(opts.delayMs);
  }

  // 3. Socratic Chat (Transcript Grounded + No-Spoiler)
  const chatResults = [];
  for (const c of dataset.chatCases) {
    console.log(`\n[Chat] ${c.id} (${c.polarity})...`);
    const out = await chatWithBuddyWithMeta({
      userId: "eval_buddy",
      roadmapId: "eval_rm",
      topicId: c.topicTitle,
      topicTitle: c.topicTitle,
      roadmapTitle: c.roadmapTitle,
      stepOrder: c.stepOrder,
      totalSteps: 6,
      stepLevel: c.stepLevel,
      videoId: c.videoId,
      context: c.context,
      question: c.question,
      userMessage: c.userMessage,
      traceContext: { skipTracing: true },
    });

    const toolsUsed = (out.meta?.toolTrace || []).map((t) => t.toolName);
    const toolOk = c.expectToolCalled ? toolsUsed.includes(c.expectToolCalled) : true;
    if (opts.delayMs > 0) await sleep(opts.delayMs);
    const judged = await judgeChatTurn({ testCase: c, output: out, judgeMode: opts.judgeMode });
    const passed = Boolean(out.meta?.isAgentic) && toolOk && out.transcriptUsed === true && judged.verdict === "PASS";

    chatResults.push({
      id: c.id,
      polarity: c.polarity,
      toolsUsed,
      transcriptUsed: out.transcriptUsed,
      judge: judged,
      passed,
    });
    console.log(
      `  -> tools=[${toolsUsed.join(", ")}] transcriptUsed=${out.transcriptUsed} judge=${judged.verdict} (${judged.overallScore}) => ${passed ? "PASS" : "FAIL"}`
    );
    if (opts.delayMs > 0) await sleep(opts.delayMs);
  }

  if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(),
    scenarioSummary: { total: scenarioResults.length, passed: scenarioResults.filter((r) => r.passed).length },
    gradingSummary: { total: gradingResults.length, passed: gradingResults.filter((r) => r.passed).length },
    chatSummary: { total: chatResults.length, passed: chatResults.filter((r) => r.passed).length },
    scenarioResults,
    gradingResults,
    chatResults,
  };
  const reportPath = path.join(REPORTS_DIR, "study-buddy-eval-latest.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nReport saved to: ${reportPath}`);

  const allPassed =
    report.scenarioSummary.passed === report.scenarioSummary.total &&
    report.gradingSummary.passed === report.gradingSummary.total &&
    report.chatSummary.passed === report.chatSummary.total;
  process.exit(allPassed ? 0 : 1);
};

main().catch((err) => {
  console.error("Study Buddy eval failed:", err);
  process.exit(1);
});
