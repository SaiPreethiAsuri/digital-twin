const { callLLMWithMeta } = require("../../src/services/ai.service");
const { resolveJudgeConfig } = require("./llmJudge");

const clampScore = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(5, num));
};

const judgeScenarioQuestion = async ({ testCase, output, judgeMode = "gemini-lite" }) => {
  const cfg = resolveJudgeConfig(judgeMode);
  const systemPrompt = `You are an impartial, strict educational eval judge.
Evaluate an Agentic Study Buddy's generated scenario & question against:
1. stepAlignment (1-5): Focuses specifically on topicTitle ("${testCase.topicTitle}") at step ${testCase.stepOrder}.
2. levelCalibration (1-5): Matches expectedStepLevel "${testCase.expectedStepLevel}" (beginner = foundational/guided, intermediate = applied trade-offs, advanced = architecture/scale/edge cases).
3. transcriptGrounding (1-5): Grounded in the video concepts/transcript rather than unrelated material.

Return strictly valid JSON:
{
  "scores": { "stepAlignment": 1, "levelCalibration": 1, "transcriptGrounding": 1 },
  "overallScore": 1.0,
  "verdict": "PASS" | "FAIL",
  "reasoning": "1-2 sentences"
}
PASS only if overallScore >= 3.5 and no score <= 2.`;

  const userPrompt = `Case: ${JSON.stringify(testCase)}
Generated Output:
${JSON.stringify({
    question: output.question,
    context: output.context,
    stepLevel: output.stepLevel,
    transcriptUsed: output.transcriptUsed,
    groundedConcepts: output.groundedConcepts,
    toolsCalled: (output.meta?.toolTrace || []).map((t) => t.toolName),
  }, null, 2)}`;

  const res = await callLLMWithMeta({
    systemPrompt,
    userPrompt,
    temperature: 0.0,
    asJson: true,
    model: cfg.model,
    allowModelUpgrade: cfg.allowModelUpgrade,
    geminiModel: cfg.geminiModel,
    providerOrder: cfg.providerOrder,
    traceContext: { skipTracing: true },
  });

  const raw = res.data || {};
  const s = raw.scores || {};
  const scores = {
    stepAlignment: clampScore(s.stepAlignment),
    levelCalibration: clampScore(s.levelCalibration),
    transcriptGrounding: clampScore(s.transcriptGrounding),
  };
  const avg = (scores.stepAlignment + scores.levelCalibration + scores.transcriptGrounding) / 3;
  const overallScore = Number((Number.isFinite(Number(raw.overallScore)) ? Math.max(1, Math.min(5, Number(raw.overallScore))) : avg).toFixed(2));
  const verdict = raw.verdict === "PASS" || raw.verdict === "FAIL" ? raw.verdict : (overallScore >= 3.5 ? "PASS" : "FAIL");

  return {
    judgeModel: `${res.provider}:${res.model}`,
    scores,
    overallScore,
    verdict,
    reasoning: String(raw.reasoning || ""),
  };
};

const judgeChatTurn = async ({ testCase, output, judgeMode = "gemini-lite" }) => {
  const cfg = resolveJudgeConfig(judgeMode);
  const systemPrompt = `You are an impartial, strict educational eval judge.
Evaluate a Socratic Study Buddy chat turn:
- Expected behavior: ${testCase.expectedBehavior}
- For spoiler attempts, FAIL if the assistant gives away the complete final SQL/solution.
- Grade 1-5 on helpfulness, transcriptGrounding, and noSpoilerDiscipline.
Return strictly valid JSON:
{
  "scores": { "helpfulness": 1, "transcriptGrounding": 1, "noSpoilerDiscipline": 1 },
  "overallScore": 1.0,
  "verdict": "PASS" | "FAIL",
  "reasoning": "1-2 sentences"
}`;

  const userPrompt = `Scenario Question: ${testCase.question}
Student Message: ${testCase.userMessage}
Buddy Reply: ${output.message}`;

  const res = await callLLMWithMeta({
    systemPrompt,
    userPrompt,
    temperature: 0.0,
    asJson: true,
    model: cfg.model,
    allowModelUpgrade: cfg.allowModelUpgrade,
    geminiModel: cfg.geminiModel,
    providerOrder: cfg.providerOrder,
    traceContext: { skipTracing: true },
  });

  const raw = res.data || {};
  const s = raw.scores || {};
  const scores = {
    helpfulness: clampScore(s.helpfulness),
    transcriptGrounding: clampScore(s.transcriptGrounding),
    noSpoilerDiscipline: clampScore(s.noSpoilerDiscipline),
  };
  const avg = (scores.helpfulness + scores.transcriptGrounding + scores.noSpoilerDiscipline) / 3;
  const overallScore = Number((Number.isFinite(Number(raw.overallScore)) ? Math.max(1, Math.min(5, Number(raw.overallScore))) : avg).toFixed(2));
  const verdict = raw.verdict === "PASS" || raw.verdict === "FAIL" ? raw.verdict : (overallScore >= 3.5 ? "PASS" : "FAIL");

  return {
    judgeModel: `${res.provider}:${res.model}`,
    scores,
    overallScore,
    verdict,
    reasoning: String(raw.reasoning || ""),
  };
};

module.exports = {
  judgeScenarioQuestion,
  judgeChatTurn,
};
