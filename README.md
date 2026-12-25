# PrepPilot AI

**PrepPilot AI** is a full-stack, AI-powered interview, coding, and career preparation platform built to close the loop between resume readiness, live interview practice, objective feedback, and targeted skill improvement.

Instead of treating resume reviews, mock interviews, coding problems, and analytics as disconnected tools, PrepPilot AI unifies them into a single guided preparation workflow.

---

## Why PrepPilot AI? (The Problem It Solves)

Most interview preparation platforms fall into one of three gaps:
1. **Static Question Banks:** Generic lists of questions that ignore your actual resume, target role, or experience level.
2. **Stateless Chatbots:** Generic AI chats that forget earlier answers, never adapt difficulty, and inflate scores even when answers are vague.
3. **Disconnected Coding Sandboxes:** Algorithm practice isolated from behavioral, system design, and communication readiness.

**PrepPilot AI** solves this by grounding interviews in your uploaded resume, conducting real-time voice/video or text interviews with adaptive follow-ups, evaluating answers with evidence-based scoring (refusing to fabricate scores when evidence is insufficient), and linking identified weaknesses directly to targeted practice and coding drills.

---

## Target Users

- **Computer Science Students & New Graduates** preparing for campus placements, internships, and entry-level SWE roles.
- **Early-to-Mid-Career Software Engineers** preparing for role-specific technical, behavioral, and coding rounds.
- **Self-Taught Developers & Career Switchers** looking for structured, realistic practice with actionable feedback on both technical depth and communication.

---

## What Makes PrepPilot AI Different

- **Resume-Grounded Personalization:** Parses your PDF resume into structured skills, experience, and projects, then uses that context to tailor interview questions and ATS readiness checks.
- **Human-Centered 15 / 30 / 45-Minute Interview Studio:** Simulates real interview pacing with structured stages, live Deepgram speech-to-text captions, ElevenLabs AI voice responses, optional webcam recording, and adaptive follow-up questions (up to 2 follow-ups per question).
- **Evidence-Based Scoring (No Hallucinated Grades):** Post-interview reports evaluate each answer against concrete evidence and speech metrics, explicitly flagging `INSUFFICIENT_EVIDENCE` instead of guessing scores on sparse or skipped responses.
- **Sandboxed Coding + Integrity Mode:** Built-in Monaco code editor backed by isolated Docker (`python:3.12-alpine`) execution, AI code analysis, and an optional integrity/proctoring mode with strike enforcement.
- **Closed-Loop Readiness Intelligence:** Tracks longitudinal performance across interviews, coding submissions, and assessments to surface concrete weak areas, daily goals, and career roadmaps.

---

## End-to-End User Journey

1. **Sign Up & Onboarding Funnel:** Authenticate via Clerk and follow a 5-step guided onboarding tracker on the Dashboard (`Upload Resume` → `Analyze Resume` → `Generate Interview` → `Complete Interview` → `View Feedback`).
2. **Upload & Analyze Resume:** Upload a PDF resume (`6 MB` max) to private Supabase Storage, extract structured data, and review ATS score and skill coverage.
3. **Configure Interview (Smart Setup):** Choose a target company, role, experience level, difficulty, and session duration (`15`, `30`, or `45` minutes)—or use **Suggested Interview** / **Smart Setup** to auto-configure from your profile.
4. **Take the Interview:**
   - **Voice & Video Studio:** Live microphone transcription via Deepgram WebSockets, real-time AI interviewer turn management, adaptive follow-up probing, stage timer warnings, and optional video recording.
   - **Text or MCQ Mode:** Structured text responses with adaptive evaluation or timed multiple-choice rounds.
5. **Review Evidence-Based Report & Replay:** Inspect overall, technical, communication, behavioral, and problem-solving scores, competency stage breakdowns, speech analytics, and replay the session timeline with bookmarks.
6. **Close the Gaps:** Practice targeted topics via **Preparation Assessments**, solve algorithmic challenges in the **Coding Workspace**, and monitor progress in **Analytics & Readiness Intelligence**, **Career Dashboard**, and **Achievements**.

## Architecture

PrepPilot AI uses a separated full-stack TypeScript architecture:

- **Frontend**: React 19, TypeScript, Vite 8, TailwindCSS 4, Shadcn UI, Zustand, Monaco Editor, Recharts
- **Backend**: Node.js, Express, TypeScript
- **Authentication**: Clerk (`@clerk/react` + `@clerk/express`) with a Clerk-to-Firebase custom token auth bridge (`POST /api/auth/firebase-token`)
- **Database**: Firebase Firestore (`firebase-admin` for authoritative backend writes; scoped client reads)
- **Blob Storage**: Supabase Storage (private `resumes` and `interview-recordings` buckets served via 5-minute signed URLs)
- **AI Engine (Text / Logic)**: Centralized `AIGateway` powered by **Groq** (`openai/gpt-oss-120b` default, `qwen/qwen3.8-27b` and `openai/gpt-oss-20b` fallbacks) with **OpenAI** (`gpt-4o-mini`) secondary fallback, concurrency limits, task budgets, caching, and telemetry
- **AI Engine (Voice & Speech)**: **Deepgram** (`nova-2`) over ticket-authenticated WebSockets (`/api/deepgram/socket` and `/api/voice/socket`) for real-time STT, and **ElevenLabs** (`eleven_turbo_v2`) for TTS
- **Code Execution Sandbox**: `dockerode` executing untrusted candidate Python code inside isolated `python:3.12-alpine` containers (network-disabled, read-only rootfs, 256 MB RAM, 5s timeout)

## Core Capabilities & Product Loop

1. **Resume Ingestion & Smart Setup**: Upload PDF resumes to private Supabase storage, extract structured profiles, compute ATS readiness, and configure target role/company interviews.
2. **Interview Generation**: Create tailored Text, MCQ, or Voice/Video interviews (`15`, `30`, or `45` minutes) with a question quality validation engine.
3. **Multi-Modal Runtime & Adaptive Follow-ups**: Engage in live voice/video or text interviews with server-owned turn state, stage timing, and dynamic follow-up questioning.
4. **Evidence-Based Feedback & Replay**: Receive structured post-interview reports (competency breakdown, speech analytics, and `INSUFFICIENT_EVIDENCE` safeguards) plus session replay with bookmarks.
5. **Readiness Intelligence & Career Coaching**: Track longitudinal readiness trends, career roadmaps, daily goals, and automated achievement unlocks.
6. **Coding Training & Integrity Mode**: Practice algorithmic problems in a Monaco workspace with Docker-isolated test execution, AI code analysis, strike enforcement, and an optional Chrome integrity companion extension (`chrome-extension/`).
7. **Preparation Assessments**: Take category, placement, and resume-grounded assessments with targeted recommendations.

## Installation & Local Development

### 1. Clone the repository
```bash
git clone https://github.com/pranavm107/ai-mock-interview.git
cd ai-mock-interview
```

### 2. Setup Environment Variables
Copy `.env.example` to `.env` in the root directory:
```bash
cp .env.example .env
```
Fill in credentials for:
- **Clerk**: `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
- **Firebase**: `VITE_FIREBASE_*` and `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
- **Supabase**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, plus backend `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (for private signed URLs)
- **AI & Voice**: `GROQ_API_KEY` (and optional `OPENAI_API_KEY` fallback), `DEEPGRAM_API_KEY`, `TTS_API_KEY` (ElevenLabs)

*(Optional for Coding Execution)*: Ensure a local Docker daemon is running with the `python:3.12-alpine` image available if you intend to run `/api/coding/execute` or `/api/coding/run-tests`.

### 3. Install Dependencies
Install packages for both the frontend and backend:
```bash
npm install
cd server
npm install
cd ..
```

### 4. Run the Servers
Run the backend and frontend concurrently in separate terminals:

**Start the Node/Express Backend:**
```bash
cd server
npm run dev
```

**Start the React/Vite Frontend:**
```bash
npm run dev
```

The frontend will be available at `http://localhost:5173` and the backend at `http://localhost:3001`.

## Production Build

```bash
# Build frontend
npm run build

# Build backend
cd server
npm run build
```

## Testing & Linting

```bash
# Lint codebase (oxlint)
npm run lint

# Run backend Vitest suite
cd server && npx vitest run

# Run full Vitest suite (frontend + backend)
npx vitest run
```
