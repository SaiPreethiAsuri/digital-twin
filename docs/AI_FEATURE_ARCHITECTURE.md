# AI Features Architecture

## Backend Architecture

- **API Layer**
  - `POST /api/ai/study-buddy/chat`
  - `POST /api/ai/roadmap/generate`
  - `GET /api/ai/roadmap/:userId`
- **Service Layer**
  - `src/services/ai.service.js` (LLM integration + structured output)
  - `src/services/analytics.service.js` (clarity/confusion/engagement/progress metrics)
  - `src/services/studyBuddy.service.js` (context + AI study buddy response)
  - `src/services/roadmap.service.js` (goal + analytics -> AI roadmap + persistence)
- **Data Layer**
  - `models/UserStats.js`
  - `models/LearningHistory.js`
  - `models/ChatMessage.js`
  - `models/LearningRoadmap.js`

## Prompt Templates

### Study Buddy Prompt (dynamic)
Built in: `src/services/studyBuddy.service.js`

Includes:
- clarity topics
- confusion topics
- study time this week
- completion rate
- engagement score
- progress snapshot
- user question

Output schema:

```json
{
  "clarityTopics": [],
  "confusionTopics": [],
  "studyTimeThisWeek": "",
  "completionRate": "",
  "recommendations": [],
  "answer": ""
}
```

### Roadmap Generator Prompt (dynamic)
Built in: `src/services/roadmap.service.js`

Includes:
- learning goal
- available study time
- clarity/confusion topics
- engagement/completion summary

Output schema:

```json
{
  "roadmap": [
    {
      "week": 1,
      "focus": "",
      "topics": [],
      "estimatedHours": 5
    }
  ]
}
```

## LLM Integration Example

Implemented in `src/services/ai.service.js`:
- `callLLM({ systemPrompt, userPrompt, temperature, asJson })`
- Uses OpenAI-compatible Chat Completions API
- Supports JSON mode via `response_format: { type: "json_object" }`
- Falls back to deterministic output when key/model fails

## Metric Computation

Implemented in `src/services/analytics.service.js`:
- **Clarity Score**
  - completion rate high
  - low rewatch ratio
  - consistent watch duration
- **Confusion Score**
  - high rewatch ratio
  - low completion
  - repeated attempts
- **Engagement Score**
  - weekly study time
  - active session days
- **Progress**
  - topics completed / total topics from `UserTopicProgress`
