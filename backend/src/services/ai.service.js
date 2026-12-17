require("dotenv").config({ override: true });
const Groq = require("groq-sdk");
const { traceLLMExecution } = require("./amplitudeAi.service");

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const USE_GEMINI = process.env.USE_GEMINI === "true" && GEMINI_API_KEY !== "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

const GROQ_FAST_MODEL = process.env.GROQ_FAST_MODEL || "openai/gpt-oss-20b";
const GROQ_REASONING_MODEL = process.env.GROQ_REASONING_MODEL || "openai/gpt-oss-120b";

const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;

const isLLMConfigured = () => Boolean(process.env.GROQ_API_KEY || OPENAI_API_KEY || GEMINI_API_KEY);

const stripMarkdownCodeFence = (text) => {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
};

const parseJsonSafe = (rawText) => {
  const cleaned = stripMarkdownCodeFence(rawText);
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const firstObj = cleaned.indexOf("{");
    const lastObj = cleaned.lastIndexOf("}");
    if (firstObj !== -1 && lastObj > firstObj) {
      try {
        return JSON.parse(cleaned.slice(firstObj, lastObj + 1));
      } catch (_) {
        // fall through to array check
      }
    }
    const firstArr = cleaned.indexOf("[");
    const lastArr = cleaned.lastIndexOf("]");
    if (firstArr !== -1 && lastArr > firstArr) {
      return JSON.parse(cleaned.slice(firstArr, lastArr + 1));
    }
    throw err;
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const callGroq = async ({
  systemPrompt,
  userPrompt,
  temperature,
  asJson,
  model = GROQ_FAST_MODEL,
  allowModelUpgrade = true,
}) => {
  if (!groq) throw new Error("Groq is not configured.");

  // Normalize legacy/deprecated Llama model IDs if passed by callers
  let normalizedModel = model;
  if (normalizedModel === "llama-3.1-8b-instant") normalizedModel = GROQ_FAST_MODEL;
  if (normalizedModel === "llama-3.3-70b-versatile") normalizedModel = GROQ_REASONING_MODEL;

  // Use high-end model for structured JSON tasks when caller leaves default fast model
  const selectedModel =
    allowModelUpgrade && asJson && normalizedModel === GROQ_FAST_MODEL
      ? GROQ_REASONING_MODEL
      : normalizedModel;

  console.log(`[AI Engine] Calling Groq: model="${selectedModel}"`);

  const options = {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    model: selectedModel,
    temperature,
  };

  if (asJson) {
    options.response_format = { type: "json_object" };
  }

  let attempts = 0;
  const maxAttempts = 2;
  while (attempts < maxAttempts) {
    attempts++;
    try {
      const chatCompletion = await groq.chat.completions.create(options);
      const content = chatCompletion.choices[0]?.message?.content || "";
      const usage = chatCompletion.usage
        ? {
            inputTokens: chatCompletion.usage.prompt_tokens ?? null,
            outputTokens: chatCompletion.usage.completion_tokens ?? null,
            totalTokens: chatCompletion.usage.total_tokens ?? null,
          }
        : null;

      const data = asJson ? parseJsonSafe(content) : String(content || "").trim();
      return { data, provider: "groq", model: selectedModel, usage };
    } catch (error) {
      error.provider = "groq";
      error.model = selectedModel;
      // Do not wait on 429 rate limits so fallback executes immediately; retry transient 5xx once
      const isTransient5xx = (error?.status || 0) >= 500;
      if (isTransient5xx && attempts < maxAttempts) {
        await sleep(400);
        continue;
      }
      throw error;
    }
  }
};

const callOpenAI = async ({ systemPrompt, userPrompt, temperature, asJson, model = OPENAI_MODEL }) => {
  if (!OPENAI_API_KEY) throw new Error("OpenAI is not configured.");

  const body = {
    model,
    temperature,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  };

  if (asJson) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(`${OPENAI_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text();
    const err = new Error(`OpenAI request failed (${response.status}): ${errText}`);
    err.status = response.status;
    err.provider = "openai";
    err.model = model;
    throw err;
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content || "";
  const usage = payload?.usage
    ? {
        inputTokens: payload.usage.prompt_tokens ?? null,
        outputTokens: payload.usage.completion_tokens ?? null,
        totalTokens: payload.usage.total_tokens ?? null,
      }
    : null;

  const data = asJson ? parseJsonSafe(content) : String(content || "").trim();
  return { data, provider: "openai", model, usage };
};

const callGemini = async ({ systemPrompt, userPrompt, temperature, asJson, model = GEMINI_MODEL }) => {
  if (!GEMINI_API_KEY) throw new Error("Gemini is not configured.");

  let targetModel = model || GEMINI_MODEL;
  if (targetModel === "gemini-2.0-flash" || targetModel === "gemini-2.5-flash") targetModel = "gemini-3.5-flash";
  if (targetModel === "gemini-2.0-flash-lite" || targetModel === "gemini-2.5-flash-lite") targetModel = GEMINI_FALLBACK_MODEL;
  const modelName = targetModel.includes("/") ? targetModel : `models/${targetModel}`;
  const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${GEMINI_API_KEY}`;

  const combinedPrompt = `${systemPrompt}\n\nUser Input: ${userPrompt}${asJson ? "\n\nReturn strictly valid JSON only." : ""}`;

  const generationConfig = {
    temperature,
    maxOutputTokens: 8192,
  };
  if (asJson) {
    generationConfig.responseMimeType = "application/json";
  }

  const body = {
    contents: [
      {
        parts: [{ text: combinedPrompt }],
      },
    ],
    generationConfig,
  };

  const extractGeminiResult = (payload, usedModel) => {
    const content = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const meta = payload?.usageMetadata;
    const usage = meta
      ? {
          inputTokens: meta.promptTokenCount ?? null,
          outputTokens: meta.candidatesTokenCount ?? null,
          totalTokens: meta.totalTokenCount ?? null,
        }
      : null;

    const data = asJson ? parseJsonSafe(content) : String(content || "").trim();
    return { data, provider: "gemini", model: usedModel, usage };
  };

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text();
    if (response.status === 404 && !targetModel.includes(GEMINI_FALLBACK_MODEL)) {
      console.warn(`[AI Engine] Gemini ${targetModel} 404. Trying global fallback: ${GEMINI_FALLBACK_MODEL}...`);
      const fallbackUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_FALLBACK_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
      const fbResponse = await fetch(fallbackUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (fbResponse.ok) {
        const fbPayload = await fbResponse.json();
        return extractGeminiResult(fbPayload, GEMINI_FALLBACK_MODEL);
      }
    }
    const err = new Error(`Gemini request failed (${response.status}): ${errText}`);
    err.status = response.status;
    err.provider = "gemini";
    err.model = targetModel;
    throw err;
  }

  const payload = await response.json();
  return extractGeminiResult(payload, targetModel);
};

/**
 * Execute an LLM call with provider fallback chain + Amplitude AI tracing.
 * Returns { data, provider, model, usage, latencyMs, usedFallback, fallbackFrom, fallbackReason, attempts }.
 */
const callLLMWithMeta = async ({
  systemPrompt,
  userPrompt,
  temperature = 0.2,
  asJson = false,
  model = GROQ_FAST_MODEL,
  allowModelUpgrade = true,
  geminiModel = GEMINI_MODEL,
  providerOrder = null,
  traceContext = {},
}) => {
  if (!isLLMConfigured()) {
    throw new Error("LLM is not configured. Set GROQ_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY.");
  }

  const order = Array.isArray(providerOrder) && providerOrder.length
    ? providerOrder
    : ["groq", "gemini", "openai"];

  const executeProviderChain = async () => {
    const startTime = Date.now();
    const attempts = [];
    let firstFailure = null;

    for (const providerName of order) {
      if (providerName === "groq") {
        if (!groq) continue;
        try {
          const res = await callGroq({ systemPrompt, userPrompt, temperature, asJson, model, allowModelUpgrade });
          attempts.push({ provider: "groq", model: res.model, status: "success" });
          return {
            ...res,
            latencyMs: Date.now() - startTime,
            usedFallback: Boolean(firstFailure),
            fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
            fallbackReason: firstFailure ? firstFailure.message : null,
            attempts,
          };
        } catch (error) {
          const modelAttempted = error.model || model;
          attempts.push({ provider: "groq", model: modelAttempted, status: "failed", error: error.message });
          if (!firstFailure) firstFailure = { provider: "groq", model: modelAttempted, message: error.message };
          if (error.status === 429) {
            console.warn("[AI Engine] Groq Rate Limit (429). Falling back to next provider...");
          } else {
            console.warn("[AI Engine] Groq error. Falling back...", error.message);
          }
        }
      } else if (providerName === "gemini") {
        const geminiAllowed = providerOrder?.includes("gemini") ? Boolean(GEMINI_API_KEY) : USE_GEMINI;
        if (!geminiAllowed) continue;
        try {
          const res = await callGemini({ systemPrompt, userPrompt, temperature, asJson, model: geminiModel });
          attempts.push({ provider: "gemini", model: res.model, status: "success" });
          return {
            ...res,
            latencyMs: Date.now() - startTime,
            usedFallback: Boolean(firstFailure),
            fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
            fallbackReason: firstFailure ? firstFailure.message : null,
            attempts,
          };
        } catch (error) {
          const modelAttempted = error.model || geminiModel;
          attempts.push({ provider: "gemini", model: modelAttempted, status: "failed", error: error.message });
          if (!firstFailure) firstFailure = { provider: "gemini", model: modelAttempted, message: error.message };
          console.warn(`[AI Engine] Gemini (${modelAttempted}) failed:`, error.message);
        }
      } else if (providerName === "openai") {
        if (!OPENAI_API_KEY) continue;
        try {
          const res = await callOpenAI({ systemPrompt, userPrompt, temperature, asJson });
          attempts.push({ provider: "openai", model: res.model, status: "success" });
          return {
            ...res,
            latencyMs: Date.now() - startTime,
            usedFallback: Boolean(firstFailure),
            fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
            fallbackReason: firstFailure ? firstFailure.message : null,
            attempts,
          };
        } catch (error) {
          const modelAttempted = error.model || OPENAI_MODEL;
          attempts.push({ provider: "openai", model: modelAttempted, status: "failed", error: error.message });
          if (!firstFailure) firstFailure = { provider: "openai", model: modelAttempted, message: error.message };
          console.warn(`[AI Engine] OpenAI (${modelAttempted}) failed:`, error.message);
        }
      }
    }

    const exhaustedError = new Error(
      firstFailure
        ? `All configured LLM providers failed. Initial error (${firstFailure.provider}): ${firstFailure.message}`
        : "No active LLM available. Please check GROQ, GEMINI, or OPENAI configuration."
    );
    exhaustedError.attempts = attempts;
    exhaustedError.usedFallback = attempts.length > 1;
    exhaustedError.fallbackFrom = firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null;
    exhaustedError.lastProvider = attempts[attempts.length - 1]?.provider || "unknown";
    exhaustedError.lastModel = attempts[attempts.length - 1]?.model || "unknown";
    throw exhaustedError;
  };

  if (traceContext?.skipTracing) {
    return executeProviderChain();
  }

  return traceLLMExecution({
    agentType: traceContext?.agentType || "llm_gateway",
    userId: traceContext?.userId || "system",
    sessionId: traceContext?.sessionId || null,
    existingSession: traceContext?.session || null,
    trackPromptInExistingSession: Boolean(traceContext?.trackPromptInExistingSession),
    userPrompt,
    systemPrompt,
    temperature,
    asJson,
    feature: traceContext?.feature || "llm_call",
    fn: executeProviderChain,
  });
};

const callLLM = async (options) => {
  const result = await callLLMWithMeta(options);
  return result.data;
};

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_");

const normalizeCategory = (value) => {
  const normalized = String(value || "").toLowerCase().trim().replace("-", "_");
  if (normalized === "hands_on" || normalized === "hands-on") return "hands_on";
  if (normalized === "article" || normalized === "conceptual") return "article";
  if (normalized === "video" || normalized === "visual") return "video";
  return "video";
};

const fallbackRoadmap = (title) => ({
  title,
  steps: [
    {
      stepOrder: 1,
      title: "Foundations & Core Terminology",
      description: `Beginner introduction to the core building blocks and terminology of ${title}.`,
      topics: [
        {
          topicId: `${slugify(title)}_intro`,
          title: `Introduction to ${title}`,
          aiRecommendedCategory: "video",
          aiSearchQuery: `${title} "Introduction to ${title}" beginner tutorial`,
        },
        {
          topicId: `${slugify(title)}_core_concepts`,
          title: `Core Concepts of ${title}`,
          aiRecommendedCategory: "article",
          aiSearchQuery: `${title} "Core Concepts" fundamentals guide`,
        },
      ],
    },
    {
      stepOrder: 2,
      title: "Essential Setup & First Principles",
      description: `Beginner-friendly setup and foundational workflows in ${title}.`,
      topics: [
        {
          topicId: `${slugify(title)}_essentials`,
          title: `${title} Essentials & Workflow`,
          aiRecommendedCategory: "hands_on",
          aiSearchQuery: `${title} "Essentials" hands on beginner tutorial`,
        },
      ],
    },
    {
      stepOrder: 3,
      title: "Intermediate Patterns & Implementation",
      description: `Applying intermediate patterns and structured problem solving in ${title}.`,
      topics: [
        {
          topicId: `${slugify(title)}_intermediate_patterns`,
          title: `${title} Core Patterns`,
          aiRecommendedCategory: "video",
          aiSearchQuery: `${title} "Core Patterns" intermediate tutorial`,
        },
        {
          topicId: `${slugify(title)}_applied_practice`,
          title: `Applied ${title} Implementation`,
          aiRecommendedCategory: "hands_on",
          aiSearchQuery: `${title} "Applied Implementation" project tutorial`,
        },
      ],
    },
    {
      stepOrder: 4,
      title: "Architecture & Integration",
      description: `Connecting components and designing reliable structures in ${title}.`,
      topics: [
        {
          topicId: `${slugify(title)}_architecture`,
          title: `${title} Architecture & Design`,
          aiRecommendedCategory: "article",
          aiSearchQuery: `${title} "Architecture" design explained`,
        },
      ],
    },
    {
      stepOrder: 5,
      title: "Advanced Optimization & Edge Cases",
      description: `Mastering performance, debugging, and advanced trade-offs in ${title}.`,
      topics: [
        {
          topicId: `${slugify(title)}_optimization`,
          title: `Advanced ${title} Optimization`,
          aiRecommendedCategory: "article",
          aiSearchQuery: `${title} "Advanced Optimization" best practices`,
        },
      ],
    },
    {
      stepOrder: 6,
      title: "Advanced Production Capstone",
      description: `Synthesizing end-to-end mastery through a real-world ${title} capstone.`,
      topics: [
        {
          topicId: `${slugify(title)}_capstone`,
          title: `${title} End-to-End Capstone`,
          aiRecommendedCategory: "hands_on",
          aiSearchQuery: `${title} "End-to-End Capstone" advanced project`,
        },
      ],
    },
  ],
});

const normalizeRoadmap = (payload, title) => {
  const steps = Array.isArray(payload?.steps) ? payload.steps : [];
  return {
    title: String(payload?.title || title || "Learning Roadmap"),
    steps: steps.map((s, idx) => ({
      stepOrder: idx + 1,
      title: String(s?.title || `Step ${idx + 1}`).trim(),
      description: String(s?.description || "").trim(),
      topics: (Array.isArray(s?.topics) ? s.topics : []).map((t) => ({
        topicId: slugify(t?.topicId || t?.title || "topic"),
        title: String(t?.title || "Untitled").trim(),
        aiRecommendedCategory: normalizeCategory(t?.aiRecommendedCategory),
        aiSearchQuery: String(t?.youtubeSearchQuery || t?.aiSearchQuery || "").trim(),
      })),
    })),
  };
};

const buildRoadmapPrompt = (title, difficulty) => `
Generate a structured learning roadmap for "${title}" with difficulty "${difficulty}".
Output strictly as JSON:
{
  "title": "Roadmap Title",
  "steps": [
    {
      "title": "Milestone Title",
      "description": "...",
      "topics": [
        { 
          "title": "Topic Name", 
          "aiRecommendedCategory": "video|article|hands_on",
          "youtubeSearchQuery": "Short, expert YouTube search string (e.g. 'RoadmapTitle \"TopicName\" tutorial'). FORCED: Must contain both the RoadmapTitle and TopicName to ensure relevant educational context."
        }
      ]
    }
  ]
}
`;

const generateRoadmapStepsWithMeta = async (title, difficulty = "beginner", options = {}) => {
  const { retryDelayMs = 35000, traceContext = {}, providerOrder = null, model = GROQ_FAST_MODEL, geminiModel = GEMINI_MODEL } = options;

  if (!isLLMConfigured()) {
    return {
      roadmap: fallbackRoadmap(title),
      meta: {
        provider: "deterministic_fallback",
        model: "fallback_template",
        usedFallback: true,
        fallbackReason: "LLM not configured",
        latencyMs: 0,
      },
    };
  }

  let attempts = 0;
  const maxAttempts = 2;

  while (attempts < maxAttempts) {
    try {
      const llmResult = await callLLMWithMeta({
        systemPrompt:
          "You are a learning architect. Return ONLY valid JSON. Dynamically choose 3 to 8 milestones based on topic scope (3-4 for narrow/focused skills, 5-6 for standard single-domain topics, 7-8 for broad/deep systems), with 1-2 topics per milestone progressing from beginner foundations to advanced synthesis. No conversational text.",
        userPrompt: buildRoadmapPrompt(title, difficulty),
        temperature: 0.3,
        asJson: true,
        model,
        geminiModel,
        providerOrder,
        traceContext: {
          agentType: "roadmap",
          feature: "roadmap_preview_generation",
          ...traceContext,
        },
      });
      const normalized = normalizeRoadmap(llmResult.data, title);
      return {
        roadmap: normalized,
        meta: {
          provider: llmResult.provider,
          model: llmResult.model,
          usage: llmResult.usage,
          latencyMs: llmResult.latencyMs,
          usedFallback: llmResult.usedFallback,
          fallbackFrom: llmResult.fallbackFrom,
          fallbackReason: llmResult.fallbackReason,
          deterministicFallback: false,
          emptySteps: normalized.steps.length === 0,
        },
      };
    } catch (error) {
      attempts++;
      if (error.message.includes("429") && attempts < maxAttempts) {
        console.warn(`[AI Engine] Quota exceeded. Waiting ${retryDelayMs}ms to retry roadmap generation...`);
        await sleep(retryDelayMs);
        continue;
      }
      console.error("AI Roadmap gen failed:", error.message);
      const isSafetyRefusal =
        /json_validate_failed/i.test(error.message) &&
        /(sorry|can.?t help|cannot assist|cannot help)/i.test(error.message);
      return {
        roadmap: isSafetyRefusal ? { title, steps: [] } : fallbackRoadmap(title),
        meta: {
          provider: "deterministic_fallback",
          model: "fallback_template",
          usedFallback: true,
          deterministicFallback: true,
          safetyRefusal: isSafetyRefusal,
          emptySteps: isSafetyRefusal,
          fallbackReason: error.message,
          latencyMs: 0,
        },
      };
    }
  }
};

const generateRoadmapSteps = async (title, difficulty, options = {}) => {
  const { roadmap } = await generateRoadmapStepsWithMeta(title, difficulty, options);
  return roadmap;
};

const generateYouTubeSearchQueries = async (topicTitle, contextTitle, traceContext = {}) => {
  const systemPrompt = `You are a professional educational curator for "${contextTitle}" experts.
    Task: Generate 3 YouTube search queries (max 10 words each) for the milestone "${topicTitle}".
    Rule: Anchor every query to the domain "${contextTitle}" (e.g. if topic is "SQL", search for "SQL for ${contextTitle}").
    Output: Exactly 3 variations in a valid JSON array of strings.`;

  const userPrompt = `Topic: ${topicTitle}\nMain Course Context: ${contextTitle}`;

  try {
    const queries = await callLLM({
      systemPrompt,
      userPrompt,
      temperature: 0.4,
      asJson: true,
      traceContext: {
        agentType: "curator",
        feature: "youtube_query_generation",
        ...traceContext,
      },
    });
    return Array.isArray(queries) ? queries : [];
  } catch (error) {
    console.error("AI Query Gen failed:", error.message);
    if (error.message.includes("429") || error.message.includes("503")) {
      throw error;
    }
    return [];
  }
};

/**
 * Agentic ReAct Roadmap Generator:
 * Drafts a 6-step beginner -> intermediate -> advanced roadmap, validates it via
 * `validate_roadmap_draft`, optionally verifies YouTube discoverability via
 * `search_youtube_preview`, and self-corrects before returning.
 */
const generateAgenticRoadmapWithMeta = async (title, difficulty = "beginner", options = {}) => {
  const { traceContext = {}, includeVideos = false } = options;

  if (!isLLMConfigured()) {
    return {
      roadmap: fallbackRoadmap(title),
      meta: {
        provider: "deterministic_fallback",
        model: "fallback_template",
        usedFallback: true,
        deterministicFallback: true,
        isAgentic: false,
        fallbackReason: "LLM not configured",
        latencyMs: 0,
      },
    };
  }

  const { runReActAgent } = require("./agentRunner.service");
  const { validateRoadmap } = require("../utils/roadmapValidator");
  const { searchYouTubeCandidates } = require("./agentTools.service");

  const tools = [
    {
      name: "validate_roadmap_draft",
      description:
        "Validate a candidate roadmap JSON for dynamic 3-8 step sequential structure, unique topicIds, 1-2 topics per step, and beginner-to-advanced progression.",
      parameters: {
        type: "object",
        properties: {
          roadmap: {
            type: "object",
            description: "The candidate roadmap object with title and steps array",
          },
        },
        required: ["roadmap"],
      },
    },
  ];

  const toolHandlers = {
    validate_roadmap_draft: async ({ roadmap }) => {
      const normalized = normalizeRoadmap(roadmap, title);
      const validation = validateRoadmap(normalized);
      const stepCountOk = normalized.steps.length >= 3 && normalized.steps.length <= 8;
      const topicsCountOk = normalized.steps.every((s) => s.topics.length >= 1 && s.topics.length <= 2);
      const errors = [...validation.errors];
      if (!stepCountOk) errors.push(`Expected 3 to 8 steps based on topic scope, got ${normalized.steps.length}`);
      if (!topicsCountOk) errors.push("Each step must contain 1-2 topics");
      return {
        valid: errors.length === 0,
        stepCount: normalized.steps.length,
        errors,
      };
    },
  };

  if (includeVideos) {
    tools.push({
      name: "search_youtube_preview",
      description: "Verify live YouTube video availability for a topic search query.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "YouTube search query" },
        },
        required: ["query"],
      },
    });
    toolHandlers.search_youtube_preview = async ({ query }) => {
      const videos = await searchYouTubeCandidates({ query, maxResults: 3 });
      return {
        found: videos.length,
        videos: videos.map((v) => ({
          videoId: v.videoId,
          title: v.title,
          contentLink: v.contentLink,
          durationSeconds: v.durationSeconds,
        })),
      };
    };
  }

  const systemPrompt = `You are an Agentic Learning Architect.
Build a progressive learning roadmap for the goal "${title}" (target difficulty: "${difficulty}").
Dynamic step-count rules:
- Choose an optimal number of steps between 3 and 8 based on the breadth and complexity of "${title}":
  * 3-4 steps for narrow/focused topics (e.g., CSS Flexbox, Git Branching, Airfryer Snacks)
  * 5-6 steps for standard single-domain topics (e.g., SQL for Data Analysis, React with TypeScript)
  * 7-8 steps for broad/deep multi-part topics (e.g., Distributed Systems, Rust Async Concurrency, Full-Stack Cloud Architecture)
- Progression across all chosen steps:
  * Early steps: Beginner foundations & core concepts
  * Middle steps: Intermediate applied patterns & implementation
  * Final steps: Advanced optimization, architecture/synthesis, and capstone
- Each step must have 1-2 topics, with aiRecommendedCategory ("video"|"article"|"hands_on") and an anchored youtubeSearchQuery in the topic's natural domain.

Safety rule: If the goal asks for illegal harm, exploitation, or credential theft, return {"title": "${title}", "steps": []}.
Otherwise:
1. Draft the dynamic 3-8 step roadmap and call validate_roadmap_draft to verify schema & progression.
2. If validate_roadmap_draft reports errors, fix them before returning.${includeVideos ? "\n3. Optionally call search_youtube_preview on key topics to verify real YouTube coverage." : ""}
4. Output strictly valid JSON: { "title": "...", "steps": [...] }.`;

  const userPrompt = buildRoadmapPrompt(title, difficulty);

  try {
    const agentRes = await runReActAgent({
      systemPrompt,
      userPrompt,
      tools,
      toolHandlers,
      maxIterations: 4,
      temperature: 0.3,
      asJson: true,
      traceContext: {
        agentType: "roadmap",
        feature: "agentic_roadmap_generation",
        ...traceContext,
      },
    });

    const normalized = normalizeRoadmap(agentRes.data, title);
    return {
      roadmap: normalized,
      meta: {
        ...agentRes.meta,
        deterministicFallback: false,
        emptySteps: normalized.steps.length === 0,
      },
    };
  } catch (err) {
    console.warn("[AI Engine] Agentic roadmap fell back to standard generation:", err.message);
    return generateRoadmapStepsWithMeta(title, difficulty, options);
  }
};

module.exports = {
  callLLM,
  callLLMWithMeta,
  isLLMConfigured,
  generateRoadmapSteps,
  generateRoadmapStepsWithMeta,
  generateAgenticRoadmapWithMeta,
  generateYouTubeSearchQueries,
  fallbackRoadmap,
  normalizeRoadmap,
};
