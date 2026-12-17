# Digital Twin — Adaptive Learning Platform

Digital Twin is a full-stack, AI-powered adaptive learning platform. It builds a personalized "digital twin" model of each learner using a reward-function-based learning engine (`B1`–`B5` weights), curates real-time learning content, generates multi-week study roadmaps, and provides a context-aware AI Study Buddy.

## Architecture

- **Frontend** (`frontend/`): React 18 + TypeScript + Vite (runs on `http://localhost:5173`)
- **Backend** (`backend/`): Node.js + Express v5 + Mongoose (runs on `http://localhost:5000`)
- **Database**: MongoDB configured as a **Replica Set** (required for Mongoose transactions used by the learning engine)

---

## Prerequisites

- **Node.js** (v18+ recommended) and **npm**
- **MongoDB Server** (`mongod` installed and available in `PATH`)
- API keys for the external services you want to enable (see [Environment Variables](#environment-variables) below)

---

## Environment Setup

> **Security Note:** Never commit `.env.local` files containing real API keys. The committed `.env` files (`backend/.env` and `frontend/.env`) are safe templates with empty secret values; put your real keys in `.env.local` (which is gitignored).

### 1. Backend (`backend/.env.local`)

The backend loads `backend/.env` first (via `backend/src/config/loadEnv.js`) and automatically overrides values with `backend/.env.local`.

```bash
cp backend/.env backend/.env.local
```

On Windows PowerShell:

```powershell
Copy-Item backend\.env backend\.env.local
```

Fill in your API keys and values in `backend/.env.local`.

### 2. Frontend (`frontend/.env.local`)

Vite automatically loads `.env` and `.env.local` (with `.env.local` taking precedence and ignored by Git).

```bash
cp frontend/.env frontend/.env.local
```

On Windows PowerShell:

```powershell
Copy-Item frontend\.env frontend\.env.local
```

---

## Environment Variables

### Backend (`backend/.env` → override in `backend/.env.local`)

| Variable | Required | Default | Description | Where to Get / Notes |
| --- | --- | --- | --- | --- |
| `MONGO_URI` | Yes | — | MongoDB connection string | Local default: `mongodb://127.0.0.1:27017/digital_twin_learning` |
| `MONGO_REPLICA_SET` | For RS init | `rs0` | Replica set name used by `mongo:init-rs` | Must match `mongod --replSet` |
| `MONGO_RS_HOST` | For RS init | `localhost:27017` | Host and port for replica set member | Used when initializing the local replica set |
| `PORT` | No | `5000` | Express server port | Frontend currently targets `http://localhost:5000` |
| `CORS_ORIGINS` | Yes (for local Vite) | `http://localhost:3000` | Comma-separated allowed browser origins | Set to `http://localhost:5173` for the Vite dev server |
| `GROQ_API_KEY` | Recommended | — | Primary low-latency LLM API key | [Groq Console](https://console.groq.com/) (at least one LLM key is needed for AI features) |
| `GROQ_FAST_MODEL` | No | `openai/gpt-oss-20b` | Fast Groq model identifier | Optional override |
| `GROQ_REASONING_MODEL` | No | `openai/gpt-oss-120b` | Reasoning/agent Groq model identifier | Optional override |
| `GEMINI_API_KEY` | Recommended | — | Google Gemini API key (fallback/alternative) | [Google AI Studio](https://aistudio.google.com/) |
| `USE_GEMINI` | No | `false` | Set to `true` to enable Gemini calls when `GEMINI_API_KEY` is set | Required if you want Gemini active |
| `GEMINI_MODEL` | No | `gemini-3.5-flash` | Gemini model for standard LLM service | Example override: `gemini-2.0-flash-lite` |
| `GEMINI_AGENT_MODEL` | No | `gemini-3.5-flash` | Gemini model for agentic runner | Optional override |
| `OPENAI_API_KEY` | No | — | Optional OpenAI fallback API key | [OpenAI Platform](https://platform.openai.com/) |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI fallback model | Optional override |
| `OPENAI_BASE_URL` | No | `https://api.openai.com/v1` | OpenAI-compatible base URL | Optional override |
| `USE_REAL_API` | No | `false` | Set to `true` to query live YouTube & Serper APIs | When not `true`, backend uses mock video/article discovery |
| `YOUTUBE_API_KEY` | When `USE_REAL_API=true` | — | YouTube Data API v3 key for video discovery | [Google Cloud Console](https://console.cloud.google.com/) (enable YouTube Data API v3) |
| `SERPER_API_KEY` | When `USE_REAL_API=true` | — | Serper Google Search API key for articles/web fallback | [Serper.dev](https://serper.dev/) |
| `USE_AGENTIC_ROADMAP` | No | `true` | Set to `false` to disable agentic roadmap generation | Enabled unless explicitly `"false"` |
| `USE_AGENTIC_CURATOR` | No | `true` | Set to `false` to disable agentic content curation | Enabled unless explicitly `"false"` |
| `AMPLITUDE_AI_API_KEY` | No | — | Amplitude API key for server-side LLM/agent tracing | [Amplitude](https://amplitude.com/); safely skipped if omitted |

### Frontend (`frontend/.env` → override in `frontend/.env.local`)

| Variable | Required | Default | Description | Where to Get / Notes |
| --- | --- | --- | --- | --- |
| `VITE_AMPLITUDE_API_KEY` | No | — | Amplitude project key for browser analytics & session replay | [Amplitude](https://amplitude.com/); analytics are disabled with a console warning if omitted |

---

## Installing Dependencies

Install packages in both `backend` and `frontend`:

```bash
cd backend && npm install
cd ../frontend && npm install
```

---

## Running the Application

Because the learning engine uses MongoDB transactions, **MongoDB must run as a replica set (`rs0`)**.

### Option A: Automated Startup (Windows PowerShell)

1. Start MongoDB replica set + backend API from `backend/`:
   ```powershell
   cd backend
   npm run dev:up
   ```
   This starts `mongod --replSet rs0` (using `C:\data\db` by default), initializes the replica set, and starts `npm run dev` on port `5000`.
2. In a second terminal, start the frontend:
   ```powershell
   cd frontend
   npm run dev
   ```
3. Open [http://localhost:5173](http://localhost:5173) in your browser.

### Option B: Manual Startup (Windows / macOS / Linux)

1. **Start MongoDB with replica set enabled** (create the data directory first if needed):
   ```bash
   mongod --dbpath /path/to/data/db --replSet rs0 --port 27017
   ```
2. **Initialize the replica set** (first time only, from `backend/`):
   ```bash
   cd backend
   npm run mongo:init-rs
   ```
3. **Start the backend server** (from `backend/`):
   ```bash
   npm run dev
   ```
   Verify health at [http://localhost:5000/health](http://localhost:5000/health).
4. **Start the frontend dev server** (in a new terminal, from `frontend/`):
   ```bash
   cd frontend
   npm run dev
   ```
5. Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Useful Scripts

### Backend (`backend/`)

- `npm run dev` — Start Express API in watch mode (`nodemon src/app.js`)
- `npm run start` — Start Express API (`node src/app.js`)
- `npm run dev:up` — PowerShell helper to start `mongod` (`rs0`), init replica set, and launch backend
- `npm run mongo:init-rs` — Initialize local MongoDB replica set
- `npm run validate:api` — Run API validation checks against the backend/DB
- `npm run eval:roadmap` / `npm run eval:roadmap:quick` — Run roadmap generation evaluations
- `npm run eval:youtube` — Run YouTube content linking evaluations
- `npm run eval:study-buddy` — Run Study Buddy evaluations
- `npm run simulate:ml` / `npm run export:ml` — Simulate or export reward logs for ML training (`backend/ml/train_model.py`)

### Frontend (`frontend/`)

- `npm run dev` — Start Vite development server (`http://localhost:5173`)
- `npm run build` — Type-check (`tsc -b`) and build production bundle
- `npm run lint` — Run ESLint
- `npm run preview` — Preview the production build locally
