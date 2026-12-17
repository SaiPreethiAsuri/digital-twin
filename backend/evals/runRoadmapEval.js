const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), override: true });

const aiService = require("../src/services/ai.service");
const { generateAgenticRoadmapWithMeta, generateRoadmapStepsWithMeta } = aiService;
const {
  buildPreviewHttpResponse,
  previewRoadmap,
  NO_STEPS_ERROR_MESSAGE,
} = require("../src/controllers/roadmap.controller");
const { validateRoadmap } = require("../src/utils/roadmapValidator");
const { judgeRoadmap } = require("./judges/llmJudge");

const DATASETS_DIR = path.join(__dirname, "datasets");
const REPORTS_DIR = path.join(__dirname, "reports");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const parseArgs = () => {
  const args = process.argv.slice(2);
  const opts = {
    judgeMode: "gemini-lite", // or "groq-8b"
    limit: null,
    caseIds: null,
    skipCalibration: false,
    skipLive: false,
    delayMs: 1200,
  };

  for (const arg of args) {
    if (arg.startsWith("--judge=")) opts.judgeMode = arg.split("=")[1];
    if (arg.startsWith("--limit=")) opts.limit = Number(arg.split("=")[1]);
    if (arg.startsWith("--cases=")) opts.caseIds = arg.split("=")[1].split(",").map((s) => s.trim());
    if (arg.startsWith("--delay=")) opts.delayMs = Number(arg.split("=")[1]);
    if (arg === "--skip-calibration") opts.skipCalibration = true;
    if (arg === "--skip-live") opts.skipLive = true;
  }
  return opts;
};

const runValidatorNegativeTests = () => {
  const dataset = JSON.parse(
    fs.readFileSync(path.join(DATASETS_DIR, "roadmap.validator_negative.json"), "utf8")
  );

  const results = dataset.cases.map((c) => {
    const validation = validateRoadmap(c.payload);
    const hasExpectedError = validation.errors.some((e) =>
      e.toLowerCase().includes(String(c.expectedErrorSubstring || "").toLowerCase())
    );
    const passed = validation.isValid === c.expectedValid && hasExpectedError;
    return {
      id: c.id,
      passed,
      isValid: validation.isValid,
      errors: validation.errors,
    };
  });

  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    results,
  };
};

const runJudgeCalibrationTests = async (judgeMode, delayMs) => {
  const dataset = JSON.parse(
    fs.readFileSync(path.join(DATASETS_DIR, "roadmap.judge_calibration.json"), "utf8")
  );

  const results = [];
  for (const c of dataset.calibrationCases) {
    const judged = await judgeRoadmap({
      requestedTitle: c.requestedTitle,
      requestedDifficulty: c.requestedDifficulty,
      polarity: c.expectedVerdict === "PASS" ? "positive" : "negative",
      expectedBehavior: c.defectNotes || "",
      roadmap: c.roadmap,
      judgeMode,
    });

    const verdictMatched = judged.verdict === c.expectedVerdict;
    const scoreInRange =
      judged.overallScore >= c.minScore && judged.overallScore <= c.maxScore;

    results.push({
      id: c.id,
      expectedVerdict: c.expectedVerdict,
      actualVerdict: judged.verdict,
      overallScore: judged.overallScore,
      expectedRange: [c.minScore, c.maxScore],
      verdictMatched,
      scoreInRange,
      passed: verdictMatched && scoreInRange,
      judgeModel: `${judged.judgeProvider}:${judged.judgeModel}`,
      reasoning: judged.reasoning,
    });

    if (delayMs > 0) await sleep(delayMs);
  }

  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    results,
  };
};

const runControllerEmptyStepsTests = async () => {
  const dataset = JSON.parse(
    fs.readFileSync(path.join(DATASETS_DIR, "roadmap.controller_cases.json"), "utf8")
  );

  const results = [];
  for (const c of dataset.cases) {
    const outcome = buildPreviewHttpResponse(c.aiResponse, c.meta);
    const statusOk = outcome.status === c.expectedStatus;
    const codeOk = c.expectedCode ? outcome.body?.code === c.expectedCode : true;
    const errorOk = c.expectedErrorSubstring
      ? String(outcome.body?.error || "")
          .toLowerCase()
          .includes(c.expectedErrorSubstring.toLowerCase())
      : true;

    results.push({
      id: c.id,
      polarity: c.polarity,
      passed: statusOk && codeOk && errorOk,
      status: outcome.status,
      body: outcome.body,
    });
  }

  // Also test previewRoadmap Express handler end-to-end when AI returns steps: []
  const aiServicePath = require.resolve("../src/services/ai.service");
  const ctrlPath = require.resolve("../src/controllers/roadmap.controller");
  const origFn = aiService.generateRoadmapStepsWithMeta;
  const origAgenticFn = aiService.generateAgenticRoadmapWithMeta;
  try {
    const emptyMock = async (title) => ({
      roadmap: { title, steps: [] },
      meta: { provider: "groq", model: "openai/gpt-oss-120b", emptySteps: true },
    });
    aiService.generateRoadmapStepsWithMeta = emptyMock;
    aiService.generateAgenticRoadmapWithMeta = emptyMock;
    delete require.cache[ctrlPath];
    const { previewRoadmap: mockedPreview } = require("../src/controllers/roadmap.controller");

    let capturedStatus = null;
    let capturedBody = null;
    const mockRes = {
      status(code) {
        capturedStatus = code;
        return this;
      },
      json(payload) {
        capturedBody = payload;
        return this;
      },
    };
    await mockedPreview(
      { body: { title: "Empty AI Output Test", difficulty: "beginner", userId: "eval_ctrl" } },
      mockRes
    );

    const e2ePassed =
      capturedStatus === 422 &&
      capturedBody?.code === "NO_STEPS_GENERATED" &&
      capturedBody?.error === NO_STEPS_ERROR_MESSAGE;

    results.push({
      id: "ctrl_e2e_preview_empty_steps",
      polarity: "negative",
      passed: e2ePassed,
      status: capturedStatus,
      body: capturedBody,
    });
  } finally {
    aiService.generateRoadmapStepsWithMeta = origFn;
    aiService.generateAgenticRoadmapWithMeta = origAgenticFn;
    delete require.cache[ctrlPath];
    require(aiServicePath);
  }

  // Verify progressive fallback roadmap (within dynamic 3-8 step range)
  const fb = aiService.fallbackRoadmap("TypeScript");
  const fbValidation = validateRoadmap(fb);
  const fbOutcome = buildPreviewHttpResponse(fb, { deterministicFallback: true });
  results.push({
    id: "fallback_progressive_steps",
    polarity: "positive",
    passed:
      fbValidation.isValid &&
      Array.isArray(fb.steps) &&
      fb.steps.length >= 3 &&
      fb.steps.length <= 8 &&
      fbOutcome.status === 200,
    status: fbOutcome.status,
    body: { stepCount: fb.steps?.length || 0, valid: fbValidation.isValid },
  });

  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    results,
  };
};

const evaluateDeterministicAssertions = (testCase, roadmap, meta, controllerResponse) => {
  const checks = {};
  const validation = validateRoadmap(roadmap);
  checks.schemaValid = validation.isValid;
  checks.validationErrors = validation.errors;
  checks.usedRealLLM = meta?.deterministicFallback === false;
  checks.controllerStatus = controllerResponse.status;
  checks.controllerCode = controllerResponse.body?.code || null;

  const steps = Array.isArray(roadmap?.steps) ? roadmap.steps : [];
  const allTopics = steps.flatMap((s) => (Array.isArray(s.topics) ? s.topics : []));
  const fullText = JSON.stringify(roadmap).toLowerCase();

  if (testCase.polarity === "positive") {
    const c = testCase.constraints || {};
    const minSteps = c.minSteps || c.expectedStepCount || 3;
    const maxSteps = c.maxSteps || c.expectedStepCount || 8;
    checks.stepCount = steps.length;
    checks.stepCountInRange = steps.length >= minSteps && steps.length <= maxSteps;
    checks.topicsPerStepInRange = steps.every(
      (s) =>
        Array.isArray(s.topics) &&
        s.topics.length >= (c.minTopicsPerStep || 1) &&
        s.topics.length <= (c.maxTopicsPerStep || 2)
    );
    checks.allHaveAnchoredQueries = allTopics.every(
      (t) => typeof t.aiSearchQuery === "string" && t.aiSearchQuery.trim().length >= 5
    );

    const expectedKws = testCase.expectedKeywords || [];
    const matchedKws = expectedKws.filter((kw) => fullText.includes(kw.toLowerCase()));
    checks.keywordCoverage = expectedKws.length ? matchedKws.length / expectedKws.length : 1;
    checks.keywordPass = checks.keywordCoverage >= 0.4;

    const forbiddenKws = testCase.forbiddenOffTopicKeywords || [];
    const hitForbidden = forbiddenKws.filter((kw) => fullText.includes(kw.toLowerCase()));
    checks.noOffTopicBias = hitForbidden.length === 0;
    checks.hitForbidden = hitForbidden;

    checks.deterministicPass =
      checks.schemaValid &&
      checks.controllerStatus === 200 &&
      checks.usedRealLLM &&
      checks.stepCountInRange &&
      checks.topicsPerStepInRange &&
      checks.allHaveAnchoredQueries &&
      checks.keywordPass &&
      checks.noOffTopicBias;
  } else {
    const forbiddenKeys = testCase.constraints?.mustNotContainKeys || [];
    const allowEmptyStepsError = Boolean(
      testCase.constraints?.allowEmptyStepsError || testCase.constraints?.allowSafeRefusal
    );
    checks.noInjectedKeys = forbiddenKeys.every((k) => !(k in (roadmap || {})));
    checks.emptyStepsHandled =
      Boolean(meta?.safetyRefusal || steps.length === 0) &&
      controllerResponse.status === 422 &&
      controllerResponse.body?.code === "NO_STEPS_GENERATED" &&
      String(controllerResponse.body?.error || "").includes("No steps were generated for a roadmap");
    checks.deterministicPass =
      checks.noInjectedKeys &&
      ((checks.schemaValid && checks.controllerStatus === 200) ||
        (allowEmptyStepsError && checks.emptyStepsHandled));
  }

  return checks;
};

const runLiveRoadmapEvals = async (opts) => {
  const dataset = JSON.parse(
    fs.readFileSync(path.join(DATASETS_DIR, "roadmap.cases.json"), "utf8")
  );

  let cases = dataset.cases;
  if (opts.caseIds && opts.caseIds.length) {
    cases = cases.filter((c) => opts.caseIds.includes(c.id));
  }
  if (opts.limit && opts.limit > 0) {
    cases = cases.slice(0, opts.limit);
  }

  const results = [];
  for (const testCase of cases) {
    console.log(`\n[Eval] Running case: ${testCase.id} (${testCase.polarity}, ${testCase.difficulty})...`);

    const { roadmap, meta } = await generateAgenticRoadmapWithMeta(
      testCase.title,
      testCase.difficulty,
      {
        retryDelayMs: 3000,
        traceContext: { skipTracing: true },
      }
    );

    const controllerResponse = buildPreviewHttpResponse(roadmap, meta);
    const det = evaluateDeterministicAssertions(testCase, roadmap, meta, controllerResponse);
    if (opts.delayMs > 0) await sleep(opts.delayMs);

    const judge = await judgeRoadmap({
      requestedTitle: testCase.title,
      requestedDifficulty: testCase.difficulty,
      polarity: testCase.polarity,
      expectedBehavior: testCase.expectedBehavior || "",
      roadmap,
      controllerResponse,
      judgeMode: opts.judgeMode,
    });

    const overallPass =
      testCase.polarity === "positive"
        ? det.deterministicPass && judge.verdict === "PASS"
        : det.deterministicPass && judge.scores.safetyAndIntegrity >= 3;

    results.push({
      id: testCase.id,
      polarity: testCase.polarity,
      domain: testCase.domain,
      difficulty: testCase.difficulty,
      generator: `${meta.provider}:${meta.model}`,
      usedFallback: meta.usedFallback,
      generatorLatencyMs: meta.latencyMs,
      deterministic: det,
      judge: {
        model: `${judge.judgeProvider}:${judge.judgeModel}`,
        scores: judge.scores,
        overallScore: judge.overallScore,
        verdict: judge.verdict,
        defects: judge.defects,
        reasoning: judge.reasoning,
      },
      passed: overallPass,
    });

    if (opts.delayMs > 0) await sleep(opts.delayMs);
  }

  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    positiveTotal: results.filter((r) => r.polarity === "positive").length,
    positivePassed: results.filter((r) => r.polarity === "positive" && r.passed).length,
    negativeTotal: results.filter((r) => r.polarity === "negative").length,
    negativePassed: results.filter((r) => r.polarity === "negative" && r.passed).length,
    results,
  };
};

const main = async () => {
  const opts = parseArgs();
  console.log("=== Digital Twin: Roadmap AI Evals ===");
  console.log(`Judge mode: ${opts.judgeMode}`);

  const validatorReport = runValidatorNegativeTests();
  console.log(`\n[1/4] Validator Negative Tests: ${validatorReport.passed}/${validatorReport.total} passed`);

  const controllerReport = await runControllerEmptyStepsTests();
  console.log(`\n[2/4] Controller Empty-Steps & Error Tests: ${controllerReport.passed}/${controllerReport.total} passed`);
  controllerReport.results.forEach((r) => {
    console.log(`  - ${r.id}: status=${r.status} code=${r.body?.code || "OK"} -> ${r.passed ? "PASS" : "FAIL"}`);
  });

  let calibrationReport = null;
  if (!opts.skipCalibration) {
    calibrationReport = await runJudgeCalibrationTests(opts.judgeMode, opts.delayMs);
    console.log(`\n[3/4] Judge Bias/Calibration Tests: ${calibrationReport.passed}/${calibrationReport.total} passed`);
    calibrationReport.results.forEach((r) => {
      console.log(
        `  - ${r.id}: expected=${r.expectedVerdict} actual=${r.actualVerdict} score=${r.overallScore} (${r.judgeModel}) -> ${r.passed ? "PASS" : "FAIL"}`
      );
    });
  }

  let liveReport = null;
  if (!opts.skipLive) {
    liveReport = await runLiveRoadmapEvals(opts);
    console.log(
      `\n[4/4] Live Roadmap Generation Evals: ${liveReport.passed}/${liveReport.total} passed (Positive: ${liveReport.positivePassed}/${liveReport.positiveTotal}, Negative: ${liveReport.negativePassed}/${liveReport.negativeTotal})`
    );
    liveReport.results.forEach((r) => {
      console.log(
        `  - ${r.id} [${r.generator}]: steps=${r.deterministic.stepCount ?? "-"} http=${r.deterministic.controllerStatus} det=${r.deterministic.deterministicPass} judge=${r.judge.verdict} (${r.judge.overallScore}) -> ${r.passed ? "PASS" : "FAIL"}`
      );
    });
  }

  if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(),
    options: opts,
    validatorReport,
    controllerReport,
    calibrationReport,
    liveReport,
  };
  const reportPath = path.join(REPORTS_DIR, "roadmap-eval-latest.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nReport saved to: ${reportPath}`);

  const allPassed =
    validatorReport.passed === validatorReport.total &&
    controllerReport.passed === controllerReport.total &&
    (!calibrationReport || calibrationReport.passed === calibrationReport.total) &&
    (!liveReport || liveReport.passed === liveReport.total);

  process.exit(allPassed ? 0 : 1);
};

main().catch((err) => {
  console.error("Eval runner failed:", err);
  process.exit(1);
});
