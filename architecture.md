# System Architecture: Digital Twin

## 1. High-Level Overview
Digital Twin follows a **Client-Server Architecture** with a specialized **AI Integration Layer**. The system is built for scalability, low-latency AI interactions, and data-driven personalization.

```mermaid
graph TD
    Client[Frontend: React/TS] <--> API[Backend: Node/Express]
    API <--> DB[(MongoDB)]
    API <--> AI_Layer[AI Engine: Groq/Gemini]
    AI_Layer <--> Search[External Content: YouTube/Articles]
```

---

## 2. Frontend Layer (The "Cognitive Sanctuary")
Built with **React 18** and **Vite**, the frontend emphasizes "Editorial Authority" and "Tonal Depth."

- **State Management**: React Hooks and Context for local UI state.
- **Routing**: React Router for navigation between Roadmap, Study Buddy, and Dashboard views.
- **Styling**: Vanilla CSS utilizing a custom design system based on surface tiers (`surface`, `surface-container`, `surface-container-lowest`) instead of traditional borders.
- **Icons**: Lucide-React for consistent, minimalist visual cues.

---

## 3. Backend Layer (Service-Oriented Express)
The backend is structured into distinct layers to separate concerns:

- **API Routes**: RESTful endpoints defining the contract between client and server.
- **Controllers**: Handle request validation and orchestrate service calls.
- **Service Layer**: Contains the core business logic:
    - `ai.service.js`: Manages LLM prompts, fallback strategies, and structured JSON output.
    - `analytics.service.js`: Computes Clarity/Confusion metrics using heuristic models of user behavior.
    - `roadmap.service.js`: Generates and manages the persistence of tailored learning paths.
- **Models (Mongoose)**:
    - **Identity**: `User`, `UserSession`
    - **Knowledge**: `Topic`, `Content` (Videos/Articles)
    - **Progress**: `Roadmap`, `UserTopicProgress`, `LearningHistory`

---

## 4. AI & Data Intelligence Loop
The core innovation of the architecture is the **Adaptive Feedback Loop**:

1.  **Interaction**: User watches content or takes a quiz.
2.  **Telemetry**: `UserSession` and `UserTopicProgress` capture interaction data (rewatches, time-on-page).
3.  **Analytics**: `analytics.service` computes a "State Update."
4.  **Refinement**: The "Digital Twin" profile is updated. When the user asks the **Study Buddy**, the query is injected with this context.
5.  **Response**: The system provides a response or adjusts the **Roadmap** in real-time.

---

## 5. Infrastructure & External Services
- **Database**: MongoDB (configured with Replica Sets for reliable transactions).
- **AI Providers**:
    - **Groq SDK**: Primary provider for lightning-fast roadmap and chat generation.
    - **Gemini API**: Secondary provider for high-context tasks and automated content auditing.
- **Content APIs**: Google Search & YouTube API for real-time educational material discovery.
