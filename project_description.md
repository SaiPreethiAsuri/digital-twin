# Digital Twin: Adaptive Learning Platform

## Overview
Digital Twin is a next-generation, AI-powered personalized learning platform designed to transform the educational experience into a "Cognitive Sanctuary." By leveraging advanced Large Language Models (LLMs) and real-time learning analytics, it provides students with a tailored environment that adapts to their pace, style, and conceptual understanding.

## Core Philosophical Pillars
- **The Cognitive Sanctuary**: A UI designed to minimize cognitive overload and maximize focus through intentional minimalist design and tonal depth.
- **Adaptive Precision**: Real-time identification of "Confusion Zones" and "Clarity Peaks," allowing the system to pivot learning materials dynamically.
- **Context-Aware Mentorship**: An AI Study Buddy that doesn't just answer questions but understands the learner's history, current struggles, and upcoming goals.

## Key Features

### 1. AI Roadmap Generation
Users define their goals and time constraints (e.g., "Learn React in 2 weeks, 5 hours/day"). The system generates a structured, multi-week roadmap with specific focus areas and estimated effort.

### 2. Adaptive Content Discovery
Unlike static courses, Digital Twin scouts for the best learning materials in real-time. It curates:
- **Video Tutorials** (YouTube integration with precision search)
- **Conceptual Articles**
- **Hands-On Labs**
The content is audited for relevance and updated based on the learner's progress.

### 3. Smart Learning Analytics
The platform tracks deep engagement metrics:
- **Clarity Score**: Measures how well a user understands a topic based on completion rates and watch behaviors.
- **Confusion Score**: Detects struggles via rewatch ratios and repeated attempts.
- **Engagement Tracking**: Monitors consistency and active session time.

### 4. AI Study Buddy
A persistent chat interface that acts as a technical mentor. It utilizes the learner's "Digital Twin" (their profile and progress data) to provide highly personalized guidance and clear up specific misunderstandings.

## Tech Stack
- **Frontend**: React.js with Vite and TypeScript, Lucide Icons, and Vanilla CSS Layering.
- **Backend**: Node.js and Express.
- **Database**: MongoDB (Mongoose) with a focus on session-based learning history.
- **AI/ML**: Integration with Groq LPU (for low-latency responses) and Gemini 2.0 Flash (for deep reasoning and fallback).
