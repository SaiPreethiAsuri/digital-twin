# AI Roadmap Generation Setup

The backend now supports LLM-based roadmap generation in:

- `backend/src/services/ai.service.js`

If an AI key is configured, `/api/roadmap/preview` uses AI output.
If not configured (or AI call fails), it falls back to a deterministic roadmap.

## Environment Variables

Add these in `backend/.env`:

```env
OPENAI_API_KEY=your_api_key
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1
```

`OPENAI_MODEL` and `OPENAI_BASE_URL` are optional.

## Validation Guarantees

AI output is normalized to match your backend schema:

- `stepOrder` is sequential
- each step has up to 2 topics
- `topicId` is snake_case
- `aiRecommendedCategory` normalized to `video | article | hands_on`

This keeps architecture and downstream recommendation logic unchanged.
