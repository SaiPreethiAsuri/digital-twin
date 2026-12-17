let aiInstance = null;
let initPromise = null;
let agents = {
  studyBuddyAgent: null,
  roadmapAgent: null,
  curatorAgent: null,
  llmGatewayAgent: null,
};

/**
 * Initialize singleton AmplitudeAI instance and module-level agents.
 * Safely returns null references when AMPLITUDE_AI_API_KEY is not configured.
 */
const initAmplitudeAI = async () => {
  if (aiInstance) {
    return { ai: aiInstance, ...agents };
  }

  const apiKey = process.env.AMPLITUDE_AI_API_KEY;
  if (!apiKey) {
    return { ai: null, ...agents };
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const ampNode = require("@amplitude/analytics-node");
        const { AmplitudeAI, AIConfig } = await import("@amplitude/ai");

        // @amplitude/analytics-node init() loads its HTTP destination plugin asynchronously;
        // await .promise before wrapping with AmplitudeAI so events are never dropped.
        const ampClient = ampNode.createInstance();
        await ampClient.init(apiKey, {
          flushIntervalMillis: 1000,
          flushQueueSize: 10,
        }).promise;

        aiInstance = new AmplitudeAI({
          amplitude: ampClient,
          config: new AIConfig({
            contentMode: "full",
            redactPii: true,
          }),
        });

        agents = {
          studyBuddyAgent: aiInstance.agent("study-buddy-agent", {
            description: "AI Study Buddy for adaptive learning scenario questions, mentoring, and evaluations",
          }),
          roadmapAgent: aiInstance.agent("roadmap-agent", {
            description: "AI Learning Architect for generating personalized study roadmaps",
          }),
          curatorAgent: aiInstance.agent("content-curator-agent", {
            description: "AI Curator for search query generation and technical content auditing",
          }),
          llmGatewayAgent: aiInstance.agent("llm-gateway-agent", {
            description: "Central LLM gateway handling primary inference and provider fallbacks",
          }),
        };
      } catch (err) {
        console.warn("[AmplitudeAI] Initialization failed:", err.message);
        aiInstance = null;
        initPromise = null;
      }
    })();
  }

  await initPromise;
  return { ai: aiInstance, ...agents };
};

const resolveAgent = (agentMap, agentType) => {
  if (agentType === "study_buddy") return agentMap.studyBuddyAgent;
  if (agentType === "roadmap") return agentMap.roadmapAgent;
  if (agentType === "curator") return agentMap.curatorAgent;
  return agentMap.llmGatewayAgent;
};

const normalizeIdentity = (userId) => {
  const raw = String(userId || "").trim();
  if (raw.length >= 5) return raw;
  if (!raw) return "anonymous_learner";
  return `user_${raw}`;
};

const runSession = async ({ agentType, userId, sessionId, prompt, fn }) => {
  const initialized = await initAmplitudeAI();
  const agent = resolveAgent(initialized, agentType);

  if (!initialized.ai || !agent) {
    return await fn(null);
  }

  const safeUserId = normalizeIdentity(userId);

  try {
    const session = agent.session({
      userId: safeUserId,
      sessionId: sessionId || `${agentType || "llm"}_${Date.now()}`,
    });
    return await session.run(async (s) => {
      if (prompt) {
        s.trackUserMessage(prompt);
      }
      return await fn(s);
    });
  } finally {
    try {
      const flushRet = initialized.ai.flush();
      if (flushRet && typeof flushRet.promise?.then === "function") {
        await flushRet.promise;
      } else {
        await flushRet;
      }
    } catch (flushErr) {
      console.warn("[AmplitudeAI] Flush warning:", flushErr.message);
    }
  }
};

const runStudyBuddySession = async ({ userId, sessionId, prompt, fn }) =>
  runSession({ agentType: "study_buddy", userId, sessionId, prompt, fn });

const runRoadmapSession = async ({ userId, sessionId, prompt, fn }) =>
  runSession({ agentType: "roadmap", userId, sessionId, prompt, fn });

/**
 * Trace an LLM gateway execution (including provider, model, latency, and fallback metadata)
 * into Amplitude AI without breaking production calls if telemetry fails.
 */
const traceLLMExecution = async ({
  agentType = "llm_gateway",
  userId = "system",
  sessionId = null,
  existingSession = null,
  trackPromptInExistingSession = false,
  userPrompt = "",
  systemPrompt = "",
  temperature = 0.2,
  asJson = false,
  feature = "llm_call",
  fn,
}) => {
  const serializeContent = (val) => {
    if (typeof val === "string") return val;
    try {
      return JSON.stringify(val);
    } catch {
      return String(val ?? "");
    }
  };

  const emitWithSession = async (s) => {
    const startMs = Date.now();
    try {
      const result = await fn();
      const latencyMs = result?.latencyMs ?? (Date.now() - startMs);

      if (s) {
        try {
          s.trackAiMessage(
            serializeContent(result?.data),
            result?.model || "unknown",
            result?.provider || "unknown",
            latencyMs,
            {
              systemPrompt: systemPrompt || null,
              temperature,
              inputTokens: result?.usage?.inputTokens ?? null,
              outputTokens: result?.usage?.outputTokens ?? null,
              totalTokens: result?.usage?.totalTokens ?? null,
              eventProperties: {
                feature,
                asJson: Boolean(asJson),
                usedFallback: Boolean(result?.usedFallback),
                fallbackFrom: result?.fallbackFrom || null,
                fallbackReason: result?.fallbackReason || null,
                fallbackAttempts: result?.attempts?.length || 1,
                attemptedProviders: Array.isArray(result?.attempts)
                  ? result.attempts.map((a) => `${a.provider}:${a.model}:${a.status}`)
                  : [],
              },
            }
          );
        } catch (trackErr) {
          console.warn("[AmplitudeAI] trackAiMessage warning:", trackErr.message);
        }
      }

      return result;
    } catch (error) {
      const latencyMs = Date.now() - startMs;
      if (s) {
        try {
          s.trackAiMessage(
            "",
            error?.lastModel || "unknown",
            error?.lastProvider || "unknown",
            latencyMs,
            {
              systemPrompt: systemPrompt || null,
              temperature,
              isError: true,
              errorMessage: error?.message || "LLM call failed",
              eventProperties: {
                feature,
                asJson: Boolean(asJson),
                usedFallback: Boolean(error?.usedFallback),
                fallbackFrom: error?.fallbackFrom || null,
                fallbackReason: error?.message || null,
                fallbackAttempts: error?.attempts?.length || 1,
              },
            }
          );
        } catch (trackErr) {
          console.warn("[AmplitudeAI] Error tracking warning:", trackErr.message);
        }
      }
      throw error;
    }
  };

  if (existingSession) {
    if (trackPromptInExistingSession && userPrompt) {
      try {
        existingSession.trackUserMessage(userPrompt);
      } catch (err) {
        console.warn("[AmplitudeAI] trackUserMessage warning:", err.message);
      }
    }
    return emitWithSession(existingSession);
  }

  return runSession({
    agentType,
    userId,
    sessionId: sessionId || `${feature}_${userId}_${Date.now()}`,
    prompt: userPrompt,
    fn: emitWithSession,
  });
};

module.exports = {
  initAmplitudeAI,
  runSession,
  runStudyBuddySession,
  runRoadmapSession,
  traceLLMExecution,
};
