# Admin Engine Tuner: AI Weights & Personality Panel

## Overview
The **Engine Tuner** is a specialized administrative interface used to calibrate the "Pedagogical Personality" of the Digital Twin learning engine. By adjusting five global weights, administrators can define how the AI responds to student behavior, how strictly it gates content, and how aggressively it pivots learning strategies.

## Global Weights (The 5 Pillars)
These weights are used by the backend `learningEngine.service.js` to compute the reward function ($R_t$) and determine state transitions.

| Weight | Parameter | Description | Impact |
| :--- | :--- | :--- | :--- |
| **Mastery** | `B1` | Focus on score and conceptual validation. | **High**: Strict gatekeeping. **Low**: Permissive progression. |
| **Confusion** | `B2` | Sensitivity to friction and struggle metrics. | **High**: Fast style pivots. **Low**: Persistent drilling. |
| **Strategy** | `B3` | Preference for diverse learning paths. | **High**: High variety. **Low**: Linear consistency. |
| **Difficulty** | `B4` | Weighting of content complexity. | Controls dynamic difficulty adjustment (DDA). |
| **Loop** | `B5` | Contextual importance of historical sessions. | Balances recent vs. long-term performance. |

---

## Key Features

### 1. Real-Time Engine Radar
A geometric visualization (polygon) that maps the current weights onto a 4-axis chart:
- **Rigidity**: (Mastery focus)
- **Velocity**: (Loop/Speed focus)
- **Agency**: (Strategy focus)
- **Empathy**: (Confusion focus)
The shape of the polygon gives an immediate "fingerprint" of the AI's current teaching style.

### 2. AI Personality Insights
The controller dynamically classifies the AI into specific "Pedagogical Personas" based on the weight distribution:
- **Rigorous Architect**: High Mastery (>0.7). Strict gates; multi-style validation mandatory.
- **Empathic Guide**: High Confusion (>0.6). Aggressive style pivots at the first sign of friction.
- **Strategic Mentor**: High Strategy (>0.5). Prioritizes exploration and path diversity.
- **Speedster Shell**: Low Mastery/Confusion. Minimal friction; high risk of superficial learning.

### 3. Live Simulation Triggers
Allows administrators to perform "what-if" testing by injecting artificial event telemetry into the engine:
- **Simulate Success**: Triggers a sequence of high-performance metrics to observe curriculum advancement.
- **Simulate Failure**: Triggers confusion metrics to test style-pivoting logic.
- **Simulate Skimming**: Tests the system's ability to detect low-engagement "speed-running" behavior.

---

## Technical Integration
- **Frontend**: `EngineTuner.tsx` (React + SVG Path Generation for Radar).
- **Backend API**:
    - `GET /api/system/weights`: Fetches current global configuration.
    - `POST /api/system/weights`: Updates global weights across the system.
    - `POST /api/vitals/simulate`: Injects simulated learner events.
- **Event Bus**: Dispatches `REFRESH_VITALS` and `REFRESH_ROADMAP` to synchronize the instructor dashboard and student views.
