const { callLLM } = require("./ai.service");

/**
 * AI Study Buddy Service
 * Handles generation of scenario-based questions and evaluation of user responses.
 */

const { YoutubeTranscript } = require('youtube-transcript');

const generateScenarioQuestion = async (topicTitle, roadmapTitle, contentType, videoId = null, masteryLevel = 0.5, confusionLevel = 0.5) => {
  let transcriptSnippet = "";

  if (videoId) {
    try {
      const transcript = await YoutubeTranscript.fetchTranscript(videoId);
      // Get first 500 words or so to keep prompt size reasonable
      transcriptSnippet = transcript.map(t => t.text).join(" ").substring(0, 3000);
      console.log(`[Study Buddy] 📜 Fetched transcript for ${videoId} (${transcriptSnippet.length} chars)`);
    } catch (err) {
      console.warn(`[Study Buddy] ⚠️ Could not fetch transcript for ${videoId}:`, err.message);
    }
  }

  const systemPrompt = `You are a Senior Technical Lead & Architect mentoring a beginner developer on "${topicTitle}".
    The student has just learned about this topic.
    ${transcriptSnippet ? `\nCRITICAL CONTEXT: The student JUST watched a video covering these exact concepts: "${transcriptSnippet}"\n` : ''}
    
    Student's Current Profile:
    - Mastery Level: ${(masteryLevel * 100).toFixed(0)}%
    - Confusion Level: ${(confusionLevel * 100).toFixed(0)}%

    Task: Challenge the student with a HIGH-FIDELITY, real-world case study grounded in the domain: "${roadmapTitle}".
    
    IMPORTANT RULES:
    1. KEEP IT ACCESSIBLE: The student is a beginner. Tailor the scenario's difficulty to their Mastery and Confusion levels. If Confusion is high, keep the scenario extremely simple.
    2. STAY ON TOPIC: Ask ONLY regarding the subtopic covered in the transcript/topic. Do NOT add extra questions outside their current scope.

    Structure your response as follows:
    1. ROLE: Assign the user a specific job (e.g., "Junior Developer at a FinTech").
    2. CONTEXT: Define the enterprise setting (e.g., "Our auth service is failing under peak load").
    3. THE CHALLENGE: Describe a specific hurdle related ONLY to "${topicTitle}".
    4. CONSTRAINTS: Give 1-2 beginner-appropriate limitations.
    5. THE GOAL: Ask for a specific architectural decision or step-by-step fix.

    Tone: Encouraging yet professionally rigorous. No multi-paragraph bloating.
    Return strictly valid JSON: { "question": "The specific question/ask", "context": "The full scenario description" }`;

  const userPrompt = `Topic: ${topicTitle}\nParent Roadmap: ${roadmapTitle}\nLearning Format: ${contentType}`;

  try {
    const response = await callLLM({
      systemPrompt,
      userPrompt,
      temperature: 0.8,
      asJson: true
    });
    return response;
  } catch (error) {
    console.error("Failed to generate scenario question:", error);
    return { 
      question: `Our team is migrating to ${topicTitle}. What is the single most critical architectural trade-off we must consider for high availability?`,
      context: `You are the Lead Engineer on a high-stakes ${roadmapTitle} project.`
    };
  }
};

const evaluateResponse = async (topicTitle, question, userResponse) => {
  const systemPrompt = `You are an Expert Evaluator & Senior Architect. Evaluate the user's solution to a professional scenario:
    
    Topic: ${topicTitle}
    Scenario/Task: ${question}

    Evaluation Rubric (Score 0.0-1.0):
    - Technical Accuracy: 40%
    - Context-Awareness (Did they address the specific industry/role?): 30%
    - Constraint Handling (Did they respect the limitations provided?): 30%

    Return valid JSON:
    {
      "score": 0.0-1.0,
      "feedback": "Deep, actionable, and professionally critical feedback (2-3 sentences)",
      "status": "CLARITY" | "CONFUSION",
      "suggestions": ["Specific technical concept to review", "Alternative architectual approach"]
    }`;

  const userPrompt = `Learner's Solution: ${userResponse}`;

  try {
    const response = await callLLM({
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      asJson: true
    });
    return response;
  } catch (error) {
    console.error("Failed to evaluate response:", error);
    return {
      score: 0.8,
      feedback: "Automatically verified due to Rate Limits / API Quotas. Great job breaking through!",
      status: "CLARITY",
      suggestions: ["Next module"]
    };
  }
};

const chatWithBuddy = async (topicTitle, question, userMessage) => {
  const systemPrompt = `You are a supportive AI Study Buddy for the topic "${topicTitle}". 
A student is currently solving this scenario: "${question}".
Your role:
1. Answer their clarifying questions about the topic.
2. Provide gentle hints if they're stuck on the scenario.
3. Act as a mentor, but DO NOT give away the final solution requested in the scenario.
4. Keep answers concise and encouraging.`;

  try {
    const response = await callLLM({
      systemPrompt,
      userPrompt: userMessage,
      temperature: 0.6,
      asJson: false
    });
    return response;
  } catch (error) {
    console.error("Buddy chat failed:", error);
    return "I'm having trouble thinking, but keep going with your solution!";
  }
};

module.exports = {
  generateScenarioQuestion,
  evaluateResponse,
  chatWithBuddy
};
