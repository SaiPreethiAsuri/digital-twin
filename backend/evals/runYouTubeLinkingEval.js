const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), override: true });

const {
  generateAgenticRoadmapWithMeta,
  fallbackRoadmap,
} = require("../src/services/ai.service");
const { searchYouTubeOptimized } = require("../src/services/youtube.service");
const { validateRoadmap } = require("../src/utils/roadmapValidator");

const DATASETS_DIR = path.join(__dirname, "datasets");
const REPORTS_DIR = path.join(__dirname, "reports");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const mapCategoryToVideoGenre = (aiRecommendedCategory) => {
  const norm = String(aiRecommendedCategory || "").toLowerCase().trim().replace("-", "_");
  if (norm === "hands_on") return "hands_on";
  if (norm === "article" || norm === "conceptual" || norm === "theoretical") return "conceptual";
  return "visual";
};

const verifyOEmbed = async (videoId) => {
  if (!videoId) return { ok: false, status: 0 };
  try {
    const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&format=json`;
    const res = await fetch(url);
    if (!res.ok) return { ok: false, status: res.status };
    const data = await res.json();
    return { ok: Boolean(data?.html && data?.title), status: res.status, oembedTitle: data?.title || null };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
};

const parseArgs = () => {
  const args = process.argv.slice(2);
  const opts = {
    caseIds: null,
    limit: null,
    allGenres: false,
    skipOembed: false,
    delayMs: 500,
  };
  for (const arg of args) {
    if (arg.startsWith("--cases=")) opts.caseIds = arg.split("=")[1].split(",").map((s) => s.trim());
    if (arg.startsWith("--limit=")) opts.limit = Number(arg.split("=")[1]);
    if (arg.startsWith("--delay=")) opts.delayMs = Number(arg.split("=")[1]);
    if (arg === "--all-genres") opts.allGenres = true;
    if (arg === "--skip-oembed") opts.skipOembed = true;
  }
  return opts;
};

const runCase = async (testCase, opts) => {
  let roadmap;
  let roadmapMeta;

  if (testCase.mode === "fallback_roadmap") {
    roadmap = fallbackRoadmap(testCase.title);
    roadmapMeta = { provider: "deterministic_fallback", model: "fallback_template" };
  } else {
    const res = await generateAgenticRoadmapWithMeta(testCase.title, testCase.difficulty, {
      retryDelayMs: 3000,
      traceContext: { skipTracing: true },
    });
    roadmap = res.roadmap;
    roadmapMeta = res.meta;
  }

  const validation = validateRoadmap(roadmap);
  const stepCount = Array.isArray(roadmap?.steps) ? roadmap.steps.length : 0;
  const validStepRange = stepCount >= 3 && stepCount <= 8;

  const usedVideoIds = new Set();
  const topicChecks = [];
  const expectRealApi = process.env.USE_REAL_API === "true";

  for (const step of roadmap.steps || []) {
    for (const topic of step.topics || []) {
      const genresToTest = opts.allGenres
        ? ["visual", "conceptual", "hands_on"]
        : [mapCategoryToVideoGenre(topic.aiRecommendedCategory)];

      for (const expectedGenre of genresToTest) {
        const results = await searchYouTubeOptimized(
          topic.title,
          expectedGenre,
          roadmap.title,
          topic.topicId,
          step.title,
          Array.from(usedVideoIds),
          { skipDbCache: true, skipTracing: true }
        );

        const video = Array.isArray(results) && results.length > 0 ? results[0] : null;
        const videoId = video?.videoId || video?.id || null;
        const actualGenre = video?.contentCategory || video?.contentType || null;
        const contentLink = video?.contentLink || "";
        const validUrl = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{6,}$/.test(contentLink);
        const genreMatched = actualGenre === expectedGenre;
        const uniqueWithinRoadmap = Boolean(videoId) && !usedVideoIds.has(videoId);
        const realApiOk = expectRealApi ? video?.isMock === false : true;

        const forbiddenJargon = Array.isArray(testCase.forbiddenTitleJargon)
          ? testCase.forbiddenTitleJargon
          : [];
        const haystack = `${video?.title || ""} ${video?.metadata?.channel || ""} ${video?.metadata?.curatorReason || ""}`.toLowerCase();
        const hitJargon = forbiddenJargon.filter((kw) => haystack.includes(kw.toLowerCase()));
        const noTechJargonLeak = hitJargon.length === 0;

        let oembedOk = true;
        let oembedStatus = null;
        if (!opts.skipOembed && videoId) {
          const oe = await verifyOEmbed(videoId);
          oembedOk = oe.ok;
          oembedStatus = oe.status;
        }

        if (videoId) usedVideoIds.add(videoId);

        const passed =
          Boolean(video) &&
          validUrl &&
          genreMatched &&
          uniqueWithinRoadmap &&
          realApiOk &&
          noTechJargonLeak &&
          oembedOk;

        topicChecks.push({
          stepOrder: step.stepOrder,
          stepTitle: step.title,
          topicId: topic.topicId,
          topicTitle: topic.title,
          aiRecommendedCategory: topic.aiRecommendedCategory,
          expectedGenre,
          actualGenre,
          videoId,
          videoTitle: video?.title || null,
          channel: video?.metadata?.channel || null,
          curatorReason: video?.metadata?.curatorReason || null,
          contentLink,
          isMock: Boolean(video?.isMock),
          durationSeconds: video?.durationSeconds ?? null,
          checks: {
            hasVideo: Boolean(video),
            validUrl,
            genreMatched,
            uniqueWithinRoadmap,
            realApiOk,
            noTechJargonLeak,
            hitJargon,
            oembedOk,
            oembedStatus,
          },
          passed,
        });

        if (opts.delayMs > 0) await sleep(opts.delayMs);
      }
    }
  }

  const topicsTotal = topicChecks.length;
  const topicsPassed = topicChecks.filter((t) => t.passed).length;

  return {
    id: testCase.id,
    mode: testCase.mode,
    title: testCase.title,
    generator: `${roadmapMeta.provider}:${roadmapMeta.model}`,
    roadmapValid: validation.isValid,
    validStepRange,
    stepCount,
    topicsTotal,
    topicsPassed,
    uniqueVideosCount: usedVideoIds.size,
    passed: validation.isValid && validStepRange && topicsTotal > 0 && topicsPassed === topicsTotal,
    topicChecks,
  };
};

const main = async () => {
  const opts = parseArgs();
  console.log("=== Digital Twin: Deterministic YouTube Video Linking Evals (No LLM Judge) ===");

  const dataset = JSON.parse(
    fs.readFileSync(path.join(DATASETS_DIR, "youtube_linking.cases.json"), "utf8")
  );
  let cases = dataset.cases;
  if (opts.caseIds && opts.caseIds.length) {
    cases = cases.filter((c) => opts.caseIds.includes(c.id));
  }
  if (opts.limit && opts.limit > 0) {
    cases = cases.slice(0, opts.limit);
  }

  const caseResults = [];
  for (const c of cases) {
    console.log(`\n[YouTube Eval] Running ${c.id} (${c.mode}: "${c.title}")...`);
    const result = await runCase(c, opts);
    caseResults.push(result);
    console.log(
      `  -> steps=${result.stepCount}, topicsLinked=${result.topicsPassed}/${result.topicsTotal}, uniqueVideos=${result.uniqueVideosCount} => ${result.passed ? "PASS" : "FAIL"}`
    );
    for (const tc of result.topicChecks) {
      if (!tc.passed) {
        console.log(
          `     [FAIL] Step ${tc.stepOrder} (${tc.topicTitle}, genre=${tc.expectedGenre}):`,
          JSON.stringify(tc.checks)
        );
      }
    }
  }

  if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(),
    options: opts,
    totalCases: caseResults.length,
    passedCases: caseResults.filter((r) => r.passed).length,
    results: caseResults,
  };
  const reportPath = path.join(REPORTS_DIR, "youtube-linking-eval-latest.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\nReport saved to: ${reportPath}`);

  process.exit(report.passedCases === report.totalCases ? 0 : 1);
};

main().catch((err) => {
  console.error("YouTube linking eval failed:", err);
  process.exit(1);
});
