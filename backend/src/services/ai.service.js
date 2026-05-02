require("dotenv").config({ override: true });
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const USE_GEMINI = process.env.USE_GEMINI === "true" && GEMINI_API_KEY !== "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";

const CATEGORY_VALUES = ["video", "article", "hands_on"];

const Groq = require("groq-sdk");
const groq = (process.env.GROQ_API_KEY) ? new Groq({ apiKey: process.env.GROQ_API_KEY }) : null;

/**
 * Common AI Utility Service
 */

const isLLMConfigured = () => Boolean(process.env.GROQ_API_KEY || OPENAI_API_KEY || GEMINI_API_KEY);

const stripMarkdownCodeFence = (text) => {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith("```")) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
};

const callGroq = async ({ systemPrompt, userPrompt, temperature, asJson, model = "llama-3.1-8b-instant" }) => {
    if (!groq) throw new Error("Groq is not configured.");
    
    // Use high-end model for roadmaps, fast model for chat
    const selectedModel = (asJson && (model === "llama-3.1-8b-instant")) 
        ? "llama-3.3-70b-versatile" 
        : model;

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
    while (attempts < 3) {
      try {
        const chatCompletion = await groq.chat.completions.create(options);
        const content = chatCompletion.choices[0]?.message?.content || "";
        
        if (!asJson) return String(content || "").trim();
        return JSON.parse(content);
      } catch (error) {
        throw error;
      }
    }
};

const callOpenAI = async ({ systemPrompt, userPrompt, temperature, asJson }) => {
    const body = {
      model: OPENAI_MODEL,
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
      throw new Error(`OpenAI request failed (${response.status}): ${errText}`);
    }
  
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content || "";
    if (!asJson) return String(content || "").trim();
    const cleaned = stripMarkdownCodeFence(content);
    return JSON.parse(cleaned);
};

const callGemini = async ({ systemPrompt, userPrompt, temperature, asJson }) => {
    // Switch to stable v1 and ensure robust model naming
    const modelName = GEMINI_MODEL.includes("/") ? GEMINI_MODEL : `models/${GEMINI_MODEL}`;
    const url = `https://generativelanguage.googleapis.com/v1/${modelName}:generateContent?key=${GEMINI_API_KEY}`;
    
    const combinedPrompt = `${systemPrompt}\n\nUser Input: ${userPrompt}${asJson ? "\n\nReturn strictly valid JSON only." : ""}`;
    
    const body = {
        contents: [{
            parts: [{ text: combinedPrompt }]
        }],
        generationConfig: {
            temperature: temperature,
            maxOutputTokens: 8192,
        }
    };

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const errText = await response.text();
            // If specific model fails with 404, try 'gemini-2.0-flash-lite' as global fallback
            if (response.status === 404 && !GEMINI_MODEL.includes("gemini-2.0-flash-lite")) {
                console.warn(`[AI Engine] Gemini ${GEMINI_MODEL} 404. Trying global fallback: gemini-2.0-flash-lite...`);
                const fallbackUrl = `https://generativelanguage.googleapis.com/v1/models/gemini-2.0-flash-lite:generateContent?key=${GEMINI_API_KEY}`;
                const fbResponse = await fetch(fallbackUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body)
                });
                if (fbResponse.ok) {
                    const fbPayload = await fbResponse.json();
                    const fbContent = fbPayload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
                    if (!asJson) return String(fbContent || "").trim();
                    const fbCleaned = stripMarkdownCodeFence(fbContent);
                    return JSON.parse(fbCleaned);
                }
            }
            throw new Error(`Gemini request failed (${response.status}): ${errText}`);
        }

        const payload = await response.json();
        const content = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (!asJson) return String(content || "").trim();
        const cleaned = stripMarkdownCodeFence(content);
        return JSON.parse(cleaned);
    } catch (e) {
        throw e;
    }
};

const callLLM = async ({
  systemPrompt,
  userPrompt,
  temperature = 0.2,
  asJson = false,
  model = "llama-3.1-8b-instant" // Default fast model
}) => {
  if (!isLLMConfigured()) {
    throw new Error("LLM is not configured. Set GROQ_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY.");
  }

  // 🥇 Try Groq first (Speed focus)
  if (groq) {
    try {
      return await callGroq({ systemPrompt, userPrompt, temperature, asJson, model });
    } catch (error) {
      if (error.status === 429) {
        console.warn(`[AI Engine] Groq Rate Limit (429). Instantly falling back to Gemini...`);
      } else {
        console.warn(`[AI Engine] Groq error. Falling back...`, error.message);
      }
    }
  }

  // 🥈 Try Gemini (Free Tier backup)
  if (USE_GEMINI) {
    try {
      return await callGemini({ systemPrompt, userPrompt, temperature, asJson });
    } catch (error) {
       console.warn(`[AI Engine] Gemini Exhausted/Failed.`);
       throw error;
    }
  }

  throw new Error("No active LLM available. Please check GROQ or GEMINI configuration.");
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
      title: "Core Fundamentals",
      description: `Exploring the essential basics of ${title}.`,
      topics: [
        { topicId: `${slugify(title)}_intro`, title: `Introduction to ${title}`, aiRecommendedCategory: "video" },
        { topicId: `${slugify(title)}_concepts`, title: `Key Concepts of ${title}`, aiRecommendedCategory: "article" }
      ]
    },
    {
      stepOrder: 2,
      title: "Intermediate Mastery",
      description: `Deep diving into the details and architecture of ${title}.`,
      topics: [
        { topicId: `${slugify(title)}_deep_dive`, title: `${title} Deep Dive`, aiRecommendedCategory: "hands_on" }
      ]
    },
    {
      stepOrder: 3,
      title: "Final Synthesis",
      description: `Putting it all together for your ${title} journey.`,
      topics: [
        { topicId: `${slugify(title)}_final`, title: `${title} Capstone Overview`, aiRecommendedCategory: "video" }
      ]
    }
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
      topics: (Array.isArray(s?.topics) ? s.topics : []).map(t => ({
          topicId: slugify(t?.topicId || t?.title || "topic"),
          title: String(t?.title || "Untitled").trim(),
          aiRecommendedCategory: normalizeCategory(t?.aiRecommendedCategory),
          aiSearchQuery: String(t?.youtubeSearchQuery || "").trim()
      }))
    }))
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

const generateRoadmapSteps = async (title, difficulty) => {
  if (!isLLMConfigured()) return fallbackRoadmap(title);
  
  let attempts = 0;
  const maxAttempts = 2;

  while (attempts < maxAttempts) {
    try {
      const structured = await callLLM({
        systemPrompt: "You are a learning architect. Return ONLY valid JSON. Keep the roadmap focused: exactly 6 milestones, 1-2 topics each. No conversational text.",
        userPrompt: buildRoadmapPrompt(title, difficulty),
        temperature: 0.3,
        asJson: true,
      });
      return normalizeRoadmap(structured, title);
    } catch (error) {
      attempts++;
      if (error.message.includes("429") && attempts < maxAttempts) {
        console.warn(`[AI Engine] Quota exceeded. Waiting 35s to retry roadmap generation...`);
        await new Promise(r => setTimeout(r, 35000));
        continue;
      }
      console.error("AI Roadmap gen failed:", error);
      return fallbackRoadmap(title);
    }
  }
};

const generateYouTubeSearchQueries = async (topicTitle, contextTitle) => {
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
      asJson: true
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

module.exports = {
  callLLM,
  isLLMConfigured,
  generateRoadmapSteps,
  generateYouTubeSearchQueries
};
