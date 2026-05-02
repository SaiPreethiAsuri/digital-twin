# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Digital Twin is a full-stack AI-powered adaptive learning platform. It builds a personalized "digital twin" model of each learner, using a reward-function-based learning engine and LLM integrations (Groq + Gemini) to generate roadmaps, curate content, and provide an AI study mentor.

## Repository Structure

```
digital-twin/
├── frontend/       # React 18 + TypeScript + Vite
└── backend/        # Node.js + Express v5 + MongoDB
```

## Commands

### Frontend (`frontend/`)
```
npm run dev        # Vite dev server
npm run build      # TypeScript check + Vite build
npm run lint       # ESLint
npm run preview    # Preview production build
```

### Backend (`backend/`)
```
npm run dev        # Nodemon watch mode (src/app.js)
npm run start      # Production start
npm run mongo:init-rs   # Initialize MongoDB replica set (required for transactions)
npm run validate:api    # Run API validation script
npm run export:ml       # Export reward logs for ML training
npm run simulate:ml     # Simulate ML reward log data
npm run dev:up          # PowerShell full dev environment startup
```

Backend runs on port 5000 by default. MongoDB replica sets are required (transactions used in learning engine).

## Architecture

### Data Flow — Adaptive Learning Loop

```
User interaction
  → UserSession + UserTopicProgress (Mongoose models)
  → analytics.service.js  (Clarity/Confusion scores)
  → learningEngine.service.js  (reward function, B1–B5 weights)
  → Digital Twin profile updated
  → aiStudyBuddy.service.js  (personalized responses)
  → roadmap.service.js  (path adjustments)
```

### Core Backend Services (`backend/src/services/`)

- **learningEngine.service.js** — Central algorithm. Computes reward scores using five configurable global weights: B1 (Mastery), B2 (Confusion), B3 (Strategy), B4 (Difficulty), B5 (Loop). Manages state transitions and personalization signals.
- **ai.service.js** — LLM abstraction layer. Groq is primary (low-latency); Gemini 2.0 Flash is fallback (high-context). All LLM calls expect structured JSON output.
- **roadmap.service.js** — Generates multi-week structured learning paths via LLM.
- **analytics.service.js** — Computes engagement metrics, Clarity/Confusion scores.
- **aiStudyBuddy.service.js** — Context-aware AI mentor using updated learner profile.
- **youtube.service.js** / **contentSearch.service.js** — Content discovery via YouTube API and Serper (Google Search).

### Backend Route → Controller → Service pattern

`backend/src/routes/` → `backend/src/controllers/` → `backend/src/services/`

11 route groups: `/api/auth`, `/api/user`, `/api/roadmap`, `/api/topic`, `/api/content`, `/api/analytics`, `/api/ai`, `/api/study-buddy`, `/api/test`, `/api/system`, `/api/vitals`

### Key Utilities (`backend/src/utils/`)

`reward.util.js`, `recommendation.util.js`, `ranking.util.js`, `userStats.util.js`, `keywordMapper.util.js`, `filter.util.js`, `classification.util.js` — these feed into the learning engine and content pipeline.

### Database Models (`backend/models/`)

15 Mongoose schemas organized by concern:
- Identity: `User`, `UserSession`
- Knowledge: `Topic`, `Content`, `Roadmap`, `RoadmapStep`
- Progress: `UserRoadmap`, `UserTopicProgress`, `UserContentInteraction`, `UserStats`
- Analytics: `RewardLog`, `LearningHistory`
- Config: `SystemConfig`, `ChatMessage`

### Frontend Structure (`frontend/src/`)

- `App.tsx` — Route definitions (React Router v7)
- `pages/` — Top-level page components (Home, Auth, Dashboard)
- `components/dashboard/` — Feature panels: Overview, Roadmap, Analytics, StudyBuddy, Explore, Profile, CreateRoadmap
- `components/admin/` — Admin tools: EngineTuner (B1–B5 weight sliders), RewardVitals
- `context/ToastContext.tsx` — Global notification system
- `index.css` — All design tokens (CSS custom properties)

## Design System

Documented in [DESIGN.md](DESIGN.md). Key rules:
- **No 1px borders** — use color/tonal shifts instead
- Surface hierarchy: `surface-container-lowest` → `surface` → `surface-container-low` → `surface-container` → `surface-container-high`
- Typography: Manrove for Display/Headlines, Inter for Body/Labels
- Primary: `#4f46e5` (Indigo), Secondary: `#006a61` (Teal), Tertiary: `#694100` (Orange/achievement)
- Glassmorphism only for floating/overlay elements
- All spacing via named tokens, not raw pixel values

## Environment Configuration

Backend requires `backend/.env` with:
- `MONGODB_URI` (replica set connection string)
- `GROQ_API_KEY`, `GEMINI_API_KEY`
- `YOUTUBE_API_KEY`, `SERPER_API_KEY`
- `JWT_SECRET`

## ML Layer

`backend/ml/` contains a Python logistic regression model. Use `npm run export:ml` / `npm run simulate:ml` to generate training data from reward logs. No test suite is currently configured.
