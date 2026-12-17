require("dotenv").config({ override: true });
const Groq = require("groq-sdk");
const { runSession } = require("./amplitudeAi.service");

const groq = process.env.GROQ_API_KEY ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const USE_GEMINI = process.env.USE_GEMINI === "true" && GEMINI_API_KEY !== "";

const GROQ_AGENT_MODEL = process.env.GROQ_REASONING_MODEL || "openai/gpt-oss-120b";
const GEMINI_AGENT_MODEL = process.env.GEMINI_AGENT_MODEL || "gemini-3.5-flash";
const GEMINI_LITE_MODEL = "gemini-3.5-flash-lite";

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
        // fall through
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

const toGeminiSchema = (schema) => {
  if (!schema || typeof schema !== "object") return schema;
  const copy = { ...schema };
  if (typeof copy.type === "string") {
    copy.type = copy.type.toUpperCase();
  }
  if (copy.properties && typeof copy.properties === "object") {
    const nextProps = {};
    for (const [k, v] of Object.entries(copy.properties)) {
      nextProps[k] = toGeminiSchema(v);
    }
    copy.properties = nextProps;
  }
  if (copy.items) {
    copy.items = toGeminiSchema(copy.items);
  }
  return copy;
};

const safeStringify = (val, maxLen = 4000) => {
  try {
    const str = typeof val === "string" ? val : JSON.stringify(val);
    return str.length > maxLen ? `${str.slice(0, maxLen)}...[truncated]` : str;
  } catch {
    return String(val ?? "");
  }
};

const executeTool = async ({ toolName, rawArgs, toolHandlers, iteration, session, toolTrace }) => {
  const start = Date.now();
  let args = {};
  try {
    args = typeof rawArgs === "string" ? JSON.parse(rawArgs || "{}") : (rawArgs || {});
  } catch {
    args = {};
  }

  const handler = toolHandlers?.[toolName];
  if (!handler) {
    const errOut = { error: `Unknown tool: ${toolName}` };
    const latencyMs = Date.now() - start;
    toolTrace.push({ iteration, toolName, args, success: false, latencyMs, outputSummary: errOut.error });
    if (session) {
      try {
        session.trackToolCall(toolName, latencyMs, false, { toolInput: args, toolOutput: errOut });
      } catch (_) {}
    }
    return errOut;
  }

  try {
    const output = await handler(args);
    const latencyMs = Date.now() - start;
    toolTrace.push({
      iteration,
      toolName,
      args,
      success: true,
      latencyMs,
      outputSummary: safeStringify(output, 400),
    });
    if (session) {
      try {
        session.trackToolCall(toolName, latencyMs, true, {
          toolInput: args,
          toolOutput: safeStringify(output, 1500),
        });
      } catch (_) {}
    }
    return output;
  } catch (err) {
    const latencyMs = Date.now() - start;
    const errOut = { error: err.message || "Tool execution failed" };
    toolTrace.push({ iteration, toolName, args, success: false, latencyMs, outputSummary: errOut.error });
    if (session) {
      try {
        session.trackToolCall(toolName, latencyMs, false, { toolInput: args, toolOutput: errOut });
      } catch (_) {}
    }
    return errOut;
  }
};

const runGroqReAct = async ({
  systemPrompt,
  userPrompt,
  tools,
  toolHandlers,
  maxIterations,
  temperature,
  asJson,
  model = GROQ_AGENT_MODEL,
  session,
}) => {
  if (!groq) throw new Error("Groq is not configured.");

  const groqTools = tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters || { type: "object", properties: {} },
    },
  }));

  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  const toolTrace = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let activeModel = model;

  for (let iter = 1; iter <= maxIterations; iter++) {
    const isLastTurn = iter === maxIterations;
    const req = {
      model: activeModel,
      messages,
      temperature,
    };

    if (!isLastTurn && groqTools.length > 0) {
      req.tools = groqTools;
      req.tool_choice = "auto";
    } else if (asJson) {
      req.response_format = { type: "json_object" };
    }

    let completion;
    try {
      completion = await groq.chat.completions.create(req);
    } catch (err) {
      if (err?.status === 429 && activeModel !== "openai/gpt-oss-20b") {
        activeModel = "openai/gpt-oss-20b";
        req.model = activeModel;
        completion = await groq.chat.completions.create(req);
      } else {
        throw err;
      }
    }
    if (completion.usage) {
      totalInputTokens += completion.usage.prompt_tokens || 0;
      totalOutputTokens += completion.usage.completion_tokens || 0;
    }

    const msg = completion.choices?.[0]?.message;
    const toolCalls = msg?.tool_calls || [];

    if (toolCalls.length > 0 && !isLastTurn) {
      messages.push({
        role: "assistant",
        content: msg.content || "",
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        const result = await executeTool({
          toolName: tc.function?.name,
          rawArgs: tc.function?.arguments,
          toolHandlers,
          iteration: iter,
          session,
          toolTrace,
        });
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: safeStringify(result, 6000),
        });
      }
      continue;
    }

    const rawContent = String(msg?.content || "").trim();
    if ((!rawContent || asJson) && !isLastTurn) {
      try {
        const data = asJson ? parseJsonSafe(rawContent) : rawContent;
        if (rawContent) {
          return {
            data,
            provider: "groq",
            model: activeModel,
            iterations: iter,
            toolTrace,
            usage: {
              inputTokens: totalInputTokens || null,
              outputTokens: totalOutputTokens || null,
              totalTokens: totalInputTokens + totalOutputTokens || null,
            },
          };
        }
      } catch (_) {
        // Fall through to one final JSON-enforced turn
      }
      messages.push({ role: "assistant", content: rawContent || "" });
      messages.push({
        role: "user",
        content: asJson
          ? "Provide your final answer strictly as valid JSON matching the requested schema."
          : "Provide your concise final answer now.",
      });
      iter = maxIterations - 1;
      continue;
    }

    const data = asJson ? parseJsonSafe(rawContent) : rawContent;
    return {
      data,
      provider: "groq",
      model: activeModel,
      iterations: iter,
      toolTrace,
      usage: {
        inputTokens: totalInputTokens || null,
        outputTokens: totalOutputTokens || null,
        totalTokens: totalInputTokens + totalOutputTokens || null,
      },
    };
  }

  throw new Error("ReAct loop exited without final response.");
};

const runGeminiReAct = async ({
  systemPrompt,
  userPrompt,
  tools,
  toolHandlers,
  maxIterations,
  temperature,
  asJson,
  model = GEMINI_AGENT_MODEL,
  session,
}) => {
  if (!GEMINI_API_KEY) throw new Error("Gemini is not configured.");

  const callGeminiOnce = async (targetModel, contents, includeTools, forceJson) => {
    const modelName = targetModel.includes("/") ? targetModel : `models/${targetModel}`;
    const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${GEMINI_API_KEY}`;

    const generationConfig = {
      temperature,
      maxOutputTokens: 8192,
    };
    if (forceJson) {
      generationConfig.responseMimeType = "application/json";
    }

    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig,
    };

    if (includeTools && tools.length > 0) {
      body.tools = [
        {
          functionDeclarations: tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: toGeminiSchema(t.parameters || { type: "object", properties: {} }),
          })),
        },
      ];
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      const err = new Error(`Gemini ReAct request failed (${res.status}): ${errText}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  };

  let activeModel = model;
  const contents = [{ role: "user", parts: [{ text: userPrompt }] }];
  const toolTrace = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  for (let iter = 1; iter <= maxIterations; iter++) {
    const isLastTurn = iter === maxIterations;
    const includeTools = !isLastTurn && tools.length > 0;
    const forceJson = asJson && !includeTools;

    let payload;
    try {
      payload = await callGeminiOnce(activeModel, contents, includeTools, forceJson);
    } catch (err) {
      if ((err.status === 404 || err.status === 503 || err.status === 429) && activeModel !== GEMINI_LITE_MODEL) {
        activeModel = GEMINI_LITE_MODEL;
        payload = await callGeminiOnce(activeModel, contents, includeTools, forceJson);
      } else {
        throw err;
      }
    }

    if (payload?.usageMetadata) {
      totalInputTokens += payload.usageMetadata.promptTokenCount || 0;
      totalOutputTokens += payload.usageMetadata.candidatesTokenCount || 0;
    }

    const candidateContent = payload?.candidates?.[0]?.content;
    const parts = candidateContent?.parts || [];
    const fnCalls = parts.filter((p) => p.functionCall);

    if (fnCalls.length > 0 && !isLastTurn) {
      contents.push(candidateContent);
      const responseParts = [];
      for (const part of fnCalls) {
        const fc = part.functionCall;
        const result = await executeTool({
          toolName: fc.name,
          rawArgs: fc.args,
          toolHandlers,
          iteration: iter,
          session,
          toolTrace,
        });
        responseParts.push({
          functionResponse: {
            name: fc.name,
            response: { result },
          },
        });
      }
      contents.push({ role: "user", parts: responseParts });
      continue;
    }

    const text = parts
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("")
      .trim();

    if (!isLastTurn) {
      try {
        if (text) {
          const data = asJson ? parseJsonSafe(text) : text;
          return {
            data,
            provider: "gemini",
            model: activeModel,
            iterations: iter,
            toolTrace,
            usage: {
              inputTokens: totalInputTokens || null,
              outputTokens: totalOutputTokens || null,
              totalTokens: totalInputTokens + totalOutputTokens || null,
            },
          };
        }
      } catch (_) {
        // Retry with tools disabled & JSON mime type forced on final synthesis
      }
      contents.push({
        role: "user",
        parts: [
          {
            text: asJson
              ? "Provide your final response strictly as valid JSON matching the requested schema."
              : "Provide your concise final response now.",
          },
        ],
      });
      iter = maxIterations - 1;
      continue;
    }

    const data = asJson ? parseJsonSafe(text) : text;
    return {
      data,
      provider: "gemini",
      model: activeModel,
      iterations: iter,
      toolTrace,
      usage: {
        inputTokens: totalInputTokens || null,
        outputTokens: totalOutputTokens || null,
        totalTokens: totalInputTokens + totalOutputTokens || null,
      },
    };
  }

  throw new Error("Gemini ReAct loop exited without final response.");
};

/**
 * Execute an agentic ReAct tool-calling loop with Groq primary + Gemini backup
 * and full Amplitude AI tool/message tracing.
 */
const runReActAgent = async ({
  systemPrompt,
  userPrompt,
  tools = [],
  toolHandlers = {},
  maxIterations = 6,
  temperature = 0.25,
  asJson = false,
  providerOrder = ["groq", "gemini"],
  groqModel = GROQ_AGENT_MODEL,
  geminiModel = GEMINI_AGENT_MODEL,
  traceContext = {},
}) => {
  const executeLoop = async (session) => {
    const startMs = Date.now();
    const attempts = [];
    let firstFailure = null;

    for (const provider of providerOrder) {
      if (provider === "groq") {
        if (!groq) continue;
        try {
          const res = await runGroqReAct({
            systemPrompt,
            userPrompt,
            tools,
            toolHandlers,
            maxIterations,
            temperature,
            asJson,
            model: groqModel,
            session,
          });
          const latencyMs = Date.now() - startMs;
          const usedFallback = Boolean(firstFailure);
          attempts.push({ provider: "groq", model: res.model, status: "success" });

          if (session) {
            try {
              session.trackAiMessage(safeStringify(res.data, 4000), res.model, "groq", latencyMs, {
                systemPrompt,
                temperature,
                inputTokens: res.usage?.inputTokens,
                outputTokens: res.usage?.outputTokens,
                totalTokens: res.usage?.totalTokens,
                eventProperties: {
                  isAgentic: true,
                  feature: traceContext.feature || "react_agent",
                  iterations: res.iterations,
                  toolCallsCount: res.toolTrace.length,
                  toolsUsed: [...new Set(res.toolTrace.map((t) => t.toolName))],
                  usedFallback,
                  fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
                  fallbackReason: firstFailure ? firstFailure.message : null,
                },
              });
            } catch (_) {}
          }

          return {
            data: res.data,
            meta: {
              provider: "groq",
              model: res.model,
              latencyMs,
              usage: res.usage,
              isAgentic: true,
              iterations: res.iterations,
              toolTrace: res.toolTrace,
              usedFallback,
              fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
              fallbackReason: firstFailure ? firstFailure.message : null,
              attempts,
            },
          };
        } catch (err) {
          attempts.push({ provider: "groq", model: groqModel, status: "failed", error: err.message });
          if (!firstFailure) firstFailure = { provider: "groq", model: groqModel, message: err.message };
          console.warn(`[Agent Runner] Groq ReAct failed, trying fallback...`, err.message);
        }
      } else if (provider === "gemini") {
        const allowed = providerOrder.includes("gemini") ? Boolean(GEMINI_API_KEY) : USE_GEMINI;
        if (!allowed) continue;
        try {
          const res = await runGeminiReAct({
            systemPrompt,
            userPrompt,
            tools,
            toolHandlers,
            maxIterations,
            temperature,
            asJson,
            model: geminiModel,
            session,
          });
          const latencyMs = Date.now() - startMs;
          const usedFallback = Boolean(firstFailure);
          attempts.push({ provider: "gemini", model: res.model, status: "success" });

          if (session) {
            try {
              session.trackAiMessage(safeStringify(res.data, 4000), res.model, "gemini", latencyMs, {
                systemPrompt,
                temperature,
                inputTokens: res.usage?.inputTokens,
                outputTokens: res.usage?.outputTokens,
                totalTokens: res.usage?.totalTokens,
                eventProperties: {
                  isAgentic: true,
                  feature: traceContext.feature || "react_agent",
                  iterations: res.iterations,
                  toolCallsCount: res.toolTrace.length,
                  toolsUsed: [...new Set(res.toolTrace.map((t) => t.toolName))],
                  usedFallback,
                  fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
                  fallbackReason: firstFailure ? firstFailure.message : null,
                },
              });
            } catch (_) {}
          }

          return {
            data: res.data,
            meta: {
              provider: "gemini",
              model: res.model,
              latencyMs,
              usage: res.usage,
              isAgentic: true,
              iterations: res.iterations,
              toolTrace: res.toolTrace,
              usedFallback,
              fallbackFrom: firstFailure ? `${firstFailure.provider}:${firstFailure.model}` : null,
              fallbackReason: firstFailure ? firstFailure.message : null,
              attempts,
            },
          };
        } catch (err) {
          attempts.push({ provider: "gemini", model: geminiModel, status: "failed", error: err.message });
          if (!firstFailure) firstFailure = { provider: "gemini", model: geminiModel, message: err.message };
          console.warn(`[Agent Runner] Gemini ReAct failed:`, err.message);
        }
      }
    }

    const totalLatency = Date.now() - startMs;
    if (session) {
      try {
        session.trackAiMessage("", "unknown", "unknown", totalLatency, {
          isError: true,
          errorMessage: firstFailure?.message || "All agentic providers failed",
          eventProperties: { isAgentic: true, feature: traceContext.feature || "react_agent" },
        });
      } catch (_) {}
    }

    throw new Error(
      firstFailure
        ? `Agentic ReAct loop failed across providers. Initial (${firstFailure.provider}): ${firstFailure.message}`
        : "No LLM providers configured for agentic ReAct loop."
    );
  };

  if (traceContext?.skipTracing) {
    return executeLoop(null);
  }

  return runSession({
    agentType: traceContext?.agentType || "llm_gateway",
    userId: traceContext?.userId || "system",
    sessionId: traceContext?.sessionId || `react_${Date.now()}`,
    prompt: userPrompt,
    fn: executeLoop,
  });
};

module.exports = {
  runReActAgent,
};
