# PrepPilot AI — Complete Technical Project Audit

**Repository:** `https://github.com/pranavm107/ai-mock-interview`  
**Audit Scope:** Read-only inspection of source code, configuration, tests, and git history (no project files were modified).  
**Primary Purpose:** Technical interview preparation and two-part LinkedIn video series (*"From Learning to Building | My 2026 Developer Journey"*).

---

## 1. Executive Summary

**PrepPilot AI** is a full-stack, AI-powered interview, coding, and career preparation platform built with a **React 19 + TypeScript + Vite 8** frontend and a **Node.js + Express + TypeScript** backend.

> **Important Architectural Reality Check (vs. Common Assumptions):**
> - **Backend:** Express.js (`server/src/index.ts`), **not** FastAPI/Python.
> - **Database & Auth:** **Clerk** for user authentication (`@clerk/react`, `@clerk/express`), **Firebase Firestore** for primary application data (with a Clerk-to-Firebase custom token auth bridge), and **Supabase Storage** exclusively for private PDF resumes and WebM interview video recordings via short-lived signed URLs. **PostgreSQL is not used.**
> - **Generative AI:** Centralized `AIGateway` (`server/src/services/ai/aiGateway.ts`) using **Groq** (`GroqProviderAdapter`, primary model `openai/gpt-oss-120b` or `GROQ_MODEL`) and **OpenAI** (`OpenAIProviderAdapter`, fallback `gpt-4o-mini` or `OPENAI_MODEL`). Although `@google/genai` and `@google/generative-ai` appear in `server/package.json` alongside a legacy `server/src/listModels.ts` script, **Gemini is not used in any active runtime feature**.
> - **Voice & Real-Time Audio:** **Deepgram** (`@deepgram/sdk`) over authenticated WebSockets (`/api/deepgram/socket` and `/api/voice/socket`) for live speech-to-text, plus **ElevenLabs** (`server/src/services/voice/ttsService.ts`) for Text-to-Speech.
> - **Docker Usage:** There are **no** `Dockerfile` or `docker-compose.yml` files for deploying the app itself. Instead, `dockerode` (`server/src/services/coding/sandboxRunner.ts`) is used at runtime to execute untrusted candidate Python code inside isolated, network-disabled `python:3.12-alpine` containers.

---

## 2. Product Problem & Target Users

### What Problem Does It Solve?
Conventional mock interview platforms typically offer static question banks, isolated coding sandboxes, or generic chatbots that forget prior context and lack structured evaluation. Candidates struggle to connect **resume readiness**, **live conversational interviewing**, **coding practice**, and **weakness-targeted follow-up practice** into one measurable loop.

### Target Users
- Computer science students, new graduates, and early-to-mid-career software engineers preparing for technical, behavioral, and coding interviews.

### Primary Use Case & Closed-Loop Value Proposition
PrepPilot AI implements a **closed-loop preparation workflow**:
1. **Resume Ingestion & Analysis:** Upload a PDF resume → extract & normalize structured data → compute ATS readiness & skill coverage.
2. **Smart Interview Setup:** Configure company, role, difficulty, duration (15 / 30 / 45 min), and optional resume-grounded context.
3. **Multi-Modal Interview Runtime:** Take a **Text**, **MCQ**, or **Voice/Video Studio** interview featuring server-orchestrated conversational turns, adaptive difficulty/follow-ups, and stage timing.
4. **Evidence-Based Post-Interview Report:** Batched AI evaluation of answers + speech analytics + deterministic scoring + competency breakdown (with explicit `INSUFFICIENT_EVIDENCE` safeguards rather than fabricated scores).
5. **Replay, Analytics & Targeted Prep:** Session replay with bookmarks, longitudinal readiness intelligence, coding workspace with proctoring/integrity enforcement, and preparation assessments.

---

## 3. Complete Feature Inventory

| Feature | Purpose | Frontend Implementation | Backend Implementation | Database / Storage Integration | Status |
|---|---|---|---|---|---|
| **Authentication & Clerk-Firebase Bridge** | Sign-in/up via Clerk and mint Firebase custom tokens for Firestore rules | `src/main.tsx`, `src/pages/SignIn.tsx`, `src/pages/SignUp.tsx`, `src/handlers/AuthHandler.tsx` | `clerkMiddleware()` in `server/src/index.ts`, `POST /api/auth/firebase-token` in `server/src/routes/authRoutes.ts` | Clerk + Firebase Auth (`createCustomToken`) + `users` collection | **Implemented** |
| **Onboarding & Dashboard State** | Track 5-step onboarding funnel & user stats | `src/pages/Dashboard.tsx`, `src/hooks/useDashboardState.ts`, `src/store/useAppStore.ts` | `GET /api/dashboard/:userId` (`dashboardController.ts`) | Firestore (`users`, `resumes`, `interviews`, `interviewReports`) | **Implemented** (Note: `useAppStore.ts` omits auth header) |
| **Resume Upload, Parsing & Analysis** | Upload PDF, extract text, structure & score via AI | `src/pages/Resume.tsx`, `src/hooks/useResume.ts`, `src/services/resumeService.ts` | `server/src/routes/resumeRoutes.ts`, `resumeController.ts`, `resumeProcessingService.ts`, `pdfParserService.ts`, `resumeAnalysisService.ts` | Supabase (`resumes` bucket, signed URLs) + Firestore (`resumes`) | **Implemented** |
| **Interview Generation & Smart Setup** | Generate tailored/suggested/MCQ interviews | `src/pages/Generate.tsx`, `src/pages/SuggestedInterview.tsx`, `src/pages/Interview.tsx` | `server/src/routes/interviewRoutes.ts`, `interviewController.ts`, `smartSetupService.ts`, `interviewGenerationService.ts`, `questionQualityService.ts` | Firestore (`interviews`, `questions`) | **Implemented** |
| **Interview Runtime (Text, Voice & Video Studio)** | Conduct 15/30/45m live interviews with adaptive follow-ups & video recording | `src/pages/InterviewRuntime.tsx`, `src/hooks/useInterviewSession.ts`, `src/hooks/useVoiceInterview.ts`, `src/hooks/useWebcam.ts`, `src/components/voice/*` | `sessionRoutes.ts`, `voiceRoutes.ts`, `conversationalTurnService.ts`, `adaptiveInterviewService.ts`, `voiceSessionService.ts`, `ttsService.ts`, `deepgramSocket.ts`, `voiceSocketHandler.ts` | Firestore (`interviewSessions`, `live_evaluations`, `sessionEvents`, `wsTickets`) + Supabase (`interview-recordings`) | **Implemented** |
| **MCQ Interview Runtime** | Multiple-choice interview flow & grading | `src/pages/MCQRuntime.tsx` | `GET /api/interviews/:id/mcq`, `POST /api/interviews/:id/mcq/submit` (`interviewController.ts`) | Firestore (`interviews`) | **Implemented** |
| **Evidence-Based Interview Reports** | Generate & view structured post-interview feedback | `src/pages/InterviewReport.tsx`, `src/hooks/useInterviewReport.ts`, `src/components/CompetencyStageBreakdown.tsx` | `interviewReportRoutes.ts`, `reportGenerationService.ts`, `questionEvaluationService.ts`, `competencyEvaluationService.ts`, `scoringEngine.ts`, `aiSummaryService.ts` | Firestore (`interviewReports`, `competencyEvidence`) | **Implemented** |
| **Interview Replay & Bookmarks** | Review timeline, transcript, and bookmark moments | `src/pages/InterviewReplay.tsx` | `replayRoutes.ts`, `replayController.ts`, `replayEngine.ts`, `bookmarkService.ts` | Firestore (`interviewSessions`, `sessionEvents`) | **Implemented** |
| **Interview Review** | Structured review generation & listing | `src/pages/InterviewReview.tsx` | `reviewRoutes.ts`, `reviewController.ts`, `reviewService.ts` | Firestore | **Implemented** |
| **Analytics & Readiness Intelligence** | Longitudinal trends, speech & skill analytics | `src/pages/AnalyticsDashboard.tsx`, `src/hooks/useAnalytics.ts`, `src/hooks/useReadiness.ts` | `analyticsRoutes.ts`, `analyticsController.ts`, `readinessController.ts`, `readinessIntelligenceService.ts` | Firestore (`interviewReports`, `interviewSessions`) | **Implemented** |
| **Career Dashboard & Coaching** | Career profile preferences, weekly/monthly coaching, roadmap | `src/pages/CareerDashboard.tsx` | `careerRoutes.ts`, `careerController.ts`, `careerAggregationService.ts` | Firestore (`careerProfiles`, `careerScores`, `learningRoadmaps`, `dailyGoals`, `weeklyCoaching`, `monthlyCoaching`) | **Implemented** |
| **Preparation Assessments & Practice** | Category/resume/placement assessments & recommendations | `src/pages/PreparationLanding.tsx`, `PreparationCategory.tsx`, `PreparationAssessment.tsx`, `PreparationResult.tsx`, `PreparationHistory.tsx`, `PreparationAnalytics.tsx`, `PreparationRecommendations.tsx`, `PreparationPractice.tsx` | `assessmentRoutes.ts`, `assessmentController.ts`, `assessmentAnalyticsController.ts`, `preparationRecommendationController.ts` | Firestore (`assessments`, `results`, `preparationRecommendations`) | **Implemented** |
| **Coding Training Platform** | Problem browser, Monaco editor, Docker sandbox execution, AI code analysis | `src/pages/CodingDashboard.tsx`, `CodingProblemDetails.tsx`, `CodingWorkspace.tsx`, `src/services/codingFrontendService.ts` | `codingRoutes.ts`, `codingController.ts`, `executionController.ts`, `codingAnalysisController.ts`, `codingAnalyticsController.ts`, `codingReadinessController.ts`, `sandboxRunner.ts` | Firestore (`codingProblems`, `codingSubmissions`, `codingDailyAssignments`) + Local Docker Daemon (`python:3.12-alpine`) | **Implemented** (Requires Docker daemon for execution) |
| **Coding Integrity / Proctoring** | Strike enforcement, tab/blur detection, optional Chrome extension | `src/services/coding/integrityDetectionService.ts`, `strikeEnforcementService.ts`, `chrome-extension/` | `integrityController.ts` (`/api/coding/integrity/*`) | Firestore (`codingIntegritySessions`, `codingActiveSessionLocks`, `codingMalpracticeRecords`, `events`) | **Implemented** |
| **Achievements & Settings** | Automated badge unlocks & user preferences | `src/pages/Achievements.tsx`, `src/pages/Settings.tsx`, `src/hooks/useAchievements.ts`, `useSettings.ts` | `achievementRoutes.ts`, `settingsRoutes.ts`, `achievementRuleEngine.ts` | Firestore (`achievementDefinitions`, `userAchievements`, `userSettings`) | **Implemented** |
| **Marketing & Legal Pages** | Landing, features, pricing, sample report, policies | `Home.tsx`, `Features.tsx`, `HowItWorks.tsx`, `About.tsx`, `Contact.tsx`, `Pricing.tsx`, `SampleReport.tsx`, `PrivacyPolicy.tsx`, `TermsOfService.tsx`, `CookiePolicy.tsx`, `RefundPolicy.tsx` | None | None | **UI / Static Content** |

---

## 4. Frontend Architecture

### Tech Stack
- **Framework:** React `19.2.7`, TypeScript `~6.0.2`, Vite `8.1.1` (`package.json`).
- **Routing:** `react-router-dom` `^7.18.1` with `createBrowserRouter` and `React.lazy()` + `Suspense` route-level code splitting (`src/routes/AppRoutes.tsx`).
- **UI & Styling:** TailwindCSS `^4.3.2` (`@tailwindcss/vite`), Shadcn UI / Base UI (`@base-ui/react`), `lucide-react` icons, `recharts` for analytics charts, `@monaco-editor/react` for coding workspace, `framer-motion` / `gsap` / `lenis` for landing animations.
- **State Management:**
  - **Zustand (`^5.0.14`):** `src/store/useAppStore.ts` (dashboard state) and `src/stores/uiStore.ts` (`isFocusMode` for distraction-free coding/interview mode).
  - **Custom Hooks:** Domain-specific state & API orchestration (`useInterviewSession`, `useVoiceInterview`, `useWebcam`, `useInterviewReport`, `useResume`, `useAnalytics`, `useReadiness`, `useAchievements`, `useSettings`).
- **Auth & API Communication:**
  - `ClerkProvider` wraps the root app in `src/main.tsx`.
  - `ProtectedLayout.tsx` gates protected routes on `useAuth()` (`isLoaded`, `userId`) and wraps children in `AuthHandler.tsx`, which mints a Firebase custom token via `POST /api/auth/firebase-token` and calls `signInWithCustomToken(auth, token)`.
  - API calls use native `fetch` against `API_BASE_URL` (`src/config/api.ts`, defaulting to `http://localhost:3001`) with `Authorization: Bearer <clerkToken>`.

### Frontend Flow Diagram
```text
[src/main.tsx (ClerkProvider)]
       │
       ▼
[src/routes/AppRoutes.tsx (createBrowserRouter + lazy chunks)]
   ├── PublicLayout  ──▶ Home, Features, Pricing, SampleReport, Legal
   ├── AuthLayout    ──▶ /sign-in/*, /sign-up/*
   └── ProtectedLayout (checks Clerk userId; toggles FocusMode via uiStore)
          │
          ▼
     [AuthHandler.tsx] ──(POST /api/auth/firebase-token)──▶ Firebase signInWithCustomToken
          │
          ▼
     Pages & Hooks (useVoiceInterview, useInterviewSession, codingFrontendService)
          ├── REST: fetch(VITE_API_URL + /api/..., Bearer Clerk JWT)
          ├── WS:   wss://.../api/voice/socket & /api/deepgram/socket (Sec-WebSocket-Protocol: ticket.<token>)
          └── Direct Firestore reads (scoped by Clerk-bridged Firebase Auth)
```

---

## 5. Backend Architecture

### Entry Point & Middleware Pipeline (`server/src/index.ts`)
1. `dotenv.config()` loads root/server environment variables.
2. `requestIdMiddleware` (`server/src/middleware/requestId.ts`) attaches a correlation `requestId` to every request.
3. `cors(createCorsOptions())` (`server/src/config/cors.ts`) enforces `ALLOWED_ORIGINS` allowlist with credentials.
4. `express.json()` parses JSON payloads (with route-specific `express.raw()` for 6 MB PDF resume uploads and 30 MB video recording uploads).
5. `clerkMiddleware()` (`@clerk/express`) attaches Clerk auth context; individual routes enforce `requireAuth()`.
6. **Health & Root:** `GET /` and `GET /health` (returns `503 { status: 'shutting_down' }` during graceful shutdown).
7. **Rate Limiting:** Sliding-window in-memory rate limiters (`server/src/middleware/rateLimiter.ts`) keyed by Clerk `userId` (or IP fallback) for interview generation (`15 / 15m`), session creation (`25 / 15m`), voice turns (`120 / 5m`), WS tickets (`30 / 5m`), and report retries (`15 / 15m`).
8. **Centralized Error Handler:** `errorHandler` (`server/src/middleware/errorHandler.ts`) sanitizes error messages, preserves 4xx status codes, logs correlated metadata, and prevents secret/stack leakage.
9. **WebSocket Upgrade & Graceful Shutdown:** `attachWebSocketUpgradeHandler` routes `/api/voice/socket` and `/api/deepgram/socket`; `setupGracefulShutdown` (`server/src/lifecycle/shutdown.ts`) closes HTTP & WS servers within `SHUTDOWN_TIMEOUT_MS` (default 10s).

---

## 6. Complete Backend API Inventory

All routes below are confirmed in `server/src/routes/*.ts` and `server/src/index.ts`. All `/api/*` routes use Clerk `requireAuth()` unless noted.

| Endpoint | Method | Purpose | Auth | Source File |
|---|---|---|---|---|
| `/` | `GET` | Service identity check | Public | `server/src/index.ts` |
| `/health` | `GET` | Readiness / shutdown probe | Public | `server/src/index.ts` |
| `/api/auth/firebase-token` | `POST` | Mint Firebase custom token from Clerk JWT | Clerk `requireAuth()` | `authRoutes.ts` |
| `/api/dashboard/:userId` | `GET` | Aggregated onboarding & dashboard stats | Clerk `requireAuth()` | `dashboardRoutes.ts` |
| `/api/resumes/upload` | `POST` | Upload raw PDF (`6mb` limit) to Supabase | Clerk `requireAuth()` | `resumeRoutes.ts` |
| `/api/resumes/:id/signed-url` | `GET` | Generate 5-min signed URL for resume PDF | Clerk `requireAuth()` | `resumeRoutes.ts` |
| `/api/resumes/:id` | `DELETE` | Delete resume metadata & Supabase object | Clerk `requireAuth()` | `resumeRoutes.ts` |
| `/api/resumes/process` | `POST` | Parse PDF & run AI resume analysis | Clerk `requireAuth()` | `resumeRoutes.ts` |
| `/api/resumes/:id/reanalyze` | `POST` | Re-run AI analysis on existing resume | Clerk `requireAuth()` | `resumeRoutes.ts` |
| `/api/interviews/smart-setup` | `POST` | AI-assisted setup extraction | Clerk + `interviewGenerationLimiter` | `interviewRoutes.ts` |
| `/api/interviews/generate` | `POST` | Generate new interview & questions | Clerk + `interviewGenerationLimiter` | `interviewRoutes.ts` |
| `/api/interviews/suggest` | `POST` | Get suggested interview configuration | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/generate-questions` | `POST` | Generate interview questions | Clerk + `interviewGenerationLimiter` | `interviewRoutes.ts` |
| `/api/interviews/test-groq` | `GET` | Dev-only Groq smoke test (403 in prod) | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/:id` | `GET` / `DELETE` | Fetch or delete interview | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/:id/regenerate` | `POST` | Regenerate interview questions | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/:id/mcq` | `GET` | Fetch MCQ interview questions | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/:id/mcq/submit` | `POST` | Submit & score MCQ interview | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/:id/recording-upload` | `POST` | Upload raw video (`30mb` limit) to Supabase | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interviews/:id/recording-url` | `GET` | Get signed playback URL for recording | Clerk `requireAuth()` | `interviewRoutes.ts` |
| `/api/interview-sessions` | `POST` | Create interview session | Clerk + `sessionCreateLimiter` | `sessionRoutes.ts` |
| `/api/interview-sessions/user/:userId` | `GET` | List user sessions | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:id` | `GET` / `DELETE` | Get or delete session | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:id/state` | `GET` | Get authoritative session & stage state | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:id/start` | `POST` | Start interview session | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:id/answer` | `POST` | Submit standard text answer | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:sessionId/adaptive-answer` | `POST` | Submit answer to adaptive engine | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:sessionId/voice-turn` | `POST` | Process conversational voice turn + TTS | Clerk + `voiceTurnLimiter` | `sessionRoutes.ts` |
| `/api/interview-sessions/:id/next` | `POST` | Advance to next question | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:id/skip` | `POST` | Skip current question | Clerk `requireAuth()` | `sessionRoutes.ts` |
| `/api/interview-sessions/:sessionId/replay` | `GET` | Fetch replay timeline & data | Clerk `requireAuth()` | `replayRoutes.ts` |
| `/api/interview-sessions/:sessionId/bookmarks` | `POST` | Add replay bookmark | Clerk `requireAuth()` | `replayRoutes.ts` |
| `/api/interview-sessions/:sessionId/bookmarks/:bookmarkId` | `PATCH` / `DELETE` | Update or delete replay bookmark | Clerk `requireAuth()` | `replayRoutes.ts` |
| `/api/interview-reports/session/:sessionId` | `GET` | Get report for a session | Clerk `requireAuth()` | `interviewReportRoutes.ts` |
| `/api/interview-reports/session/:sessionId/retry` | `POST` | Retry failed report generation | Clerk + `reportRetryLimiter` | `interviewReportRoutes.ts` |
| `/api/interview-reports/user/:userId` | `GET` | List user reports | Clerk `requireAuth()` | `interviewReportRoutes.ts` |
| `/api/interview-reports/:reportId` | `DELETE` | Delete report | Clerk `requireAuth()` | `interviewReportRoutes.ts` |
| `/api/voice/ws-ticket` | `POST` | Issue single-use Deepgram WS ticket | Clerk + `wsTicketLimiter` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/ws-ticket` | `POST` | Issue single-use Voice WS ticket | Clerk + `wsTicketLimiter` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/start` | `POST` | Start active voice session | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/stop` | `POST` | Stop active voice session | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/replay` | `POST` | Replay question audio via TTS | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/status` | `GET` | Get voice session status | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/start-answer` | `POST` | Mark answer start | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/finish-answer` | `POST` | Mark answer finish | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/restart-answer` | `POST` | Restart current answer | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/voice/session/:sessionId/next-question` | `POST` | Advance voice question | Clerk `requireAuth()` | `voiceRoutes.ts` |
| `/api/reviews/:sessionId/generate` | `POST` | Generate session review | Clerk `requireAuth()` | `reviewRoutes.ts` |
| `/api/reviews/:sessionId` | `GET` | Get session review | Clerk `requireAuth()` | `reviewRoutes.ts` |
| `/api/reviews` | `GET` | List user reviews | Clerk `requireAuth()` | `reviewRoutes.ts` |
| `/api/reviews/:reviewId` | `DELETE` | Delete review | Clerk `requireAuth()` | `reviewRoutes.ts` |
| `/api/career/profile` | `GET` / `PUT` | Get or update career profile preferences | Clerk `requireAuth()` | `careerRoutes.ts` |
| `/api/career/dashboard` | `GET` | Career dashboard data | Clerk `requireAuth()` | `careerRoutes.ts` |
| `/api/career/metrics`, `/score`, `/weekly`, `/monthly`, `/roadmap`, `/daily-goals` | `GET` | Career metrics, scores, coaching & roadmap | Clerk `requireAuth()` | `careerRoutes.ts` |
| `/api/career/generate` | `POST` | Generate AI career coaching | Clerk `requireAuth()` | `careerRoutes.ts` |
| `/api/analytics` | `GET` | Unified user analytics | Clerk `requireAuth()` | `analyticsRoutes.ts` |
| `/api/analytics/readiness` | `GET` | Longitudinal readiness intelligence | Clerk `requireAuth()` | `analyticsRoutes.ts` |
| `/api/achievements`, `/definitions`, `/user` | `GET` | Achievements & user unlock progress | Clerk `requireAuth()` | `achievementRoutes.ts` |
| `/api/assessments` | `GET` | List assessments | Clerk `requireAuth()` | `assessmentRoutes.ts` |
| `/api/assessments/stats`, `/analytics`, `/recommendations` | `GET` | Assessment stats, analytics & recommendations | Clerk `requireAuth()` | `assessmentRoutes.ts` |
| `/api/assessments/resume/generate`, `/placement/generate` | `POST` | Generate resume or placement assessment | Clerk `requireAuth()` | `assessmentRoutes.ts` |
| `/api/assessments/:assessmentId`, `/:assessmentId/result` | `GET` | Get assessment or result | Clerk `requireAuth()` | `assessmentRoutes.ts` |
| `/api/assessments/:assessmentId/submit` | `POST` | Submit assessment answers | Clerk `requireAuth()` | `assessmentRoutes.ts` |
| `/api/coding/dashboard`, `/analytics`, `/readiness`, `/submissions`, `/problems/:slug` | `GET` | Coding dashboard, analytics, readiness, problem & submissions | Clerk `requireAuth()` | `codingRoutes.ts` |
| `/api/coding/execute`, `/run-tests`, `/submit`, `/analyze` | `POST` | Execute code in Docker, run tests, submit, AI analyze | Clerk `requireAuth()` | `codingRoutes.ts` |
| `/api/coding/integrity/*` | `POST` / `GET` | Integrity session lifecycle, signals, heartbeat, malpractice | Clerk `requireAuth()` | `codingRoutes.ts` |
| `/api/settings` | `GET` / `PATCH` / `PUT` | User interview/app settings | Clerk `requireAuth()` | `settingsRoutes.ts` |

**WebSocket Endpoints (`server/src/websocket/upgradeHandler.ts`):**
- `ws(s)://.../api/voice/socket?sessionId=<id>` — Voice interview control & real-time events (`TRANSCRIPT`, `USER_PAUSED`, `AI_SPEAKING`, `AI_FINISHED`, `STAGE_CHANGED`, `TIME_WARNING`, etc.).
- `ws(s)://.../api/deepgram/socket` — Raw audio streaming proxy to Deepgram Live Transcription.
- Both require origin allowlist validation + single-use ticket passed via `Sec-WebSocket-Protocol: ticket.<value>` (`wsAuth.ts`), never via URL query tokens.

---

## 7. Database, Storage & Authentication Architecture

### Responsibilities of Each Service
1. **Clerk (Primary Identity Provider):** Handles sign-up/sign-in UI, session management, and backend JWT verification via `@clerk/express`.
2. **Firebase Firestore (Primary NoSQL Database):** Stores all structured application entities. Authoritative writes happen on the backend via `firebase-admin` (`server/src/config/firebaseAdmin.ts`), while `AuthHandler.tsx` bridges Clerk identity to Firebase Auth (`POST /api/auth/firebase-token` → `signInWithCustomToken`) so client reads are scoped to `request.auth.uid == userId`.
   - *Collections observed in code:* `users`, `resumes`, `interviews`, `questions`, `interviewSessions`, `live_evaluations` (subcollection), `interviewReports`, `competencyEvidence`, `sessionEvents`, `events`, `wsTickets`, `ai_usage_events`, `assessments`, `results`, `preparationRecommendations`, `careerProfiles`, `careerScores`, `learningRoadmaps`, `dailyGoals`, `weeklyCoaching`, `monthlyCoaching`, `codingProblems`, `codingSubmissions`, `codingDailyAssignments`, `codingIntegritySessions`, `codingActiveSessionLocks`, `codingMalpracticeRecords`, `achievementDefinitions`, `userAchievements`, `userSettings`.
   - *Important Security Note:* `firestore.rules` explicitly states `// PROPOSED FIRESTORE SECURITY RULES (FOR REVIEW ONLY — NOT DEPLOYED)`, and `firebase.json` only references `firestore.indexes.json` (not `firestore.rules`).
3. **Supabase Storage (Private Blob Storage Only):** Used exclusively for two private buckets (`resumes` and `interview-recordings`) accessed via `SUPABASE_SERVICE_ROLE_KEY` on the backend (`server/src/services/storageService.ts`). Paths are validated against traversal and scoped to `${userId}/...`, returning 5-minute signed URLs (`DEFAULT_SIGNED_URL_TTL_SECONDS = 300`).
4. **PostgreSQL:** **Not used anywhere in the project.**

```text
┌──────────────┐     Clerk JWT      ┌──────────────────────────┐
│ React Client │ ─────────────────▶ │ Express Backend          │
│              │ ◀───────────────── │ (Clerk requireAuth())    │
│              │  Firebase Custom   └────────────┬─────────────┘
│              │  Token + Signed URLs            │
└──────┬───────┘                                 ├───────────────────────────┐
       │                                         ▼                           ▼
       │ (Scoped Reads)               ┌─────────────────────┐     ┌─────────────────────┐
       └─────────────────────────────▶│ Firebase Firestore  │     │ Supabase Storage    │
                                      │ (Admin SDK Writes)  │     │ (resumes, recordings│
                                      └─────────────────────┘     │  via Signed URLs)   │
                                                                  └─────────────────────┘
```

---

## 8. Generative AI & Voice Integration

### Central AI Gateway (`server/src/services/ai/aiGateway.ts`)
Rather than scattering direct LLM SDK calls across controllers, PrepPilot AI routes LLM requests through a singleton **`AIGateway`**:
- **Primary Provider:** **Groq** (`GroqProviderAdapter` in `server/src/services/ai/providers/groqAdapter.ts`), defaulting to `process.env.GROQ_MODEL || 'openai/gpt-oss-120b'`, with model fallbacks `['qwen/qwen3.8-27b', 'openai/gpt-oss-20b']` (`taskConfig.ts`).
- **Secondary Fallback Provider:** **OpenAI** (`OpenAIProviderAdapter` in `server/src/services/ai/providers/openaiAdapter.ts`), defaulting to `process.env.OPENAI_MODEL || 'gpt-4o-mini'`.
- **Gemini Status:** `@google/genai` and `@google/generative-ai` are listed in `server/package.json` with a standalone `server/src/listModels.ts` utility, but **no active route or service calls Gemini**.
- **Resilience & Controls:**
  - **Concurrency Control & Admission Limits** (`concurrencyController.ts`): `AI_MAX_CONCURRENT_REQUESTS=10`, `AI_MAX_CONCURRENT_PER_USER=3`, bounded queue (`10`, `3000ms` timeout).
  - **Task Budgets & Rate Limits** (`budgetManager.ts`, `taskConfig.ts`): Per-task sliding-window RPM and token ceilings.
  - **Caching & Request Coalescing** (`aiCache.ts`): User-scoped caching (e.g., 24h for `RESUME_ANALYSIS`, 1h for `SMART_SETUP`).
  - **Retries, Timeouts & Provider Fallback:** `AbortController` per-attempt timeouts; bounded retries; automatic fallback to secondary Groq models and then OpenAI (unless error is `CLIENT_ERROR`, `ABORTED`, `AUTH_ERROR`, `OVERLOAD`, or `BUDGET_EXCEEDED`).
  - **Structured Output & Validation:** Uses `response_format: { type: 'json_object' }` and schema/custom validators (`responseValidator.ts`).
  - **Telemetry & Cost Accounting:** Records `ai_usage_events` in Firestore (`aiTelemetryService.ts`, `costCalculator.ts`).
- **Streaming & RAG:** LLM responses are **not streamed** (`stream: false` in `groqAdapter.ts`); they are returned after full JSON generation and validation. **No vector database or RAG pipeline** is implemented; resume grounding is done by injecting extracted structured resume summaries directly into prompts (`conversationalTurnService.ts`, `resumePrompt.ts`).

### Prompt Architecture
Prompts are modularized in `server/src/prompts/` and `server/src/services/adaptive/promptBuilder.ts`:
- `interviewPrompt.ts`: Requests strict JSON array of `{ question, difficulty, category, expectedAnswer, followUps }`.
- `adaptive/promptBuilder.ts`: Combines `interviewerPersonality` + `adaptiveDifficultyService` + `ConversationMemory` (topics covered, weak/strong areas, answer history) to return `{ score, extractedSkills, extractedWeaknesses, suggestedFollowUp, followUpType }`.

### Real-Time Voice Pipeline
```text
Mic Audio (Browser) ──WS (/api/deepgram/socket, ticket auth)──▶ deepgramSocket.ts ──▶ Deepgram (nova-2)
                                                                                              │
Transcript ◀──────────────────────────────────────────────────────────────────────────────────┘
    │
    ▼
POST /api/interview-sessions/:sessionId/voice-turn
    ├── conversationalTurnService.ts (State machine: INIT → WAITING_FOR_READY → SELF_INTRO → NEXT_QUESTION / FOLLOW_UP → COMPLETED)
    ├── AIGateway (CONVERSATIONAL_ADAPTIVE_TURN / FOLLOW_UP_EVALUATION)
    └── TTSService (ElevenLabs eleven_turbo_v2) ──▶ Returns audioBase64 + next stage/timing state
```

---

## 9. Complete Interview Workflow (End-to-End)

1. **Setup & Generation:** User uploads resume (`POST /api/resumes/upload` → `POST /api/resumes/process`) or uses Smart Setup (`POST /api/interviews/smart-setup`), then generates an interview (`POST /api/interviews/generate`) with role, company, difficulty, and duration (`15`, `30`, or `45` minutes).
2. **Session Initialization:** Frontend creates a session (`POST /api/interview-sessions`) and starts it (`POST /api/interview-sessions/:id/start`). Server initializes `SessionTimingState` and `InterviewStageState` (`stageTimingService.ts`).
3. **Voice/Video Studio Connection (if voice mode):** Frontend requests single-use WS tickets (`POST /api/voice/ws-ticket` and `POST /api/voice/session/:sessionId/ws-ticket`), starts voice session (`POST /api/voice/session/:sessionId/start`), and opens WebSockets using `Sec-WebSocket-Protocol: ticket.<value>`.
4. **Conversational / Adaptive Turn Loop:**
   - Candidate speaks (transcribed live via Deepgram) or submits text (`POST /api/interview-sessions/:sessionId/voice-turn` or `.../adaptive-answer` or `.../answer`).
   - `conversationalTurnService.ts` validates session state, updates `ConversationMemory`, calls `processAdaptiveAnswer` / `decideNextStageTurn`, enforces `MAX_FOLLOW_UPS_PER_QUESTION = 2` and stage time budgets, synthesizes AI speech via ElevenLabs, and persists `SessionAnswer` + `sessionEvents`.
5. **Completion & Video Upload:** On completion, optional webcam recording (`video/webm`) is uploaded (`POST /api/interviews/:id/recording-upload`).
6. **Report Generation:** `generateInterviewReport` (`server/src/services/report/reportGenerationService.ts`) deduplicates in-flight requests, reconstructs base + self-intro + adaptive follow-up questions, evaluates answers in batches via `AIGateway`, computes deterministic scores (`scoringEngine.ts`), runs speech analytics (`speechAnalyticsEngine.ts`), builds competency evaluations, and persists to `interviewReports`.
7. **Post-Interview Review:** User views `InterviewReport` (`/report/:sessionId`), `InterviewReplay` (`/replay/:sessionId`), and `AnalyticsDashboard` (`/analytics`).

---

## 10. Docker, Coding Sandbox & Deployment Details

- **App Containerization:** **No `Dockerfile` or `docker-compose.yml` exists** in the repository for deploying the frontend or backend.
- **Frontend Deployment:** Configured for **Vercel** via `vercel.json` with an SPA rewrite rule (`"destination": "/index.html"` for non-API/asset routes).
- **Backend Deployment:** Designed for **Render** (evidenced by commit `10b4037` *"fix(server): add @supabase/supabase-js dependency for Render build"* and `docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md`). Build command: `cd server && npm run build` (`tsc`); start command: `npm start` (`node dist/index.js`).
- **Runtime Docker Sandbox (`server/src/services/coding/sandboxRunner.ts`):**
  - Uses `dockerode` connecting to `/var/run/docker.sock` to run candidate Python code inside `python:3.12-alpine`.
  - Hardened with `NetworkDisabled: true`, `Memory: 256MB`, `MemorySwap: 256MB`, `NanoCpus: 1e9`, `PidsLimit: 64`, `CapDrop: ['ALL']`, `no-new-privileges`, `ReadonlyRootfs: true`, `User: 'guest'`, 5-second timeout, and 1 MB output cap.
  - **Operational Caveat:** In PaaS environments without a Docker socket (like standard Render web services), `/api/coding/execute` will return `SANDBOX_ERROR`.

---

## 11. Engineering Challenges & Solutions (Evidence-Based)

| Challenge | Evidence in Repo | Implemented Solution | Relevant Files | Verified Status |
|---|---|---|---|---|
| **Bridging Clerk Auth with Firestore Rules** | Commit `1755dc7` & `AuthHandler.tsx` | Backend endpoint mints Firebase custom tokens from Clerk JWTs; frontend signs into Firebase Auth silently. | `src/handlers/AuthHandler.tsx`, `server/src/routes/authRoutes.ts` | **Verified** |
| **Securing WebSocket Upgrades Without URL Token Leaks** | Commit `97b5002` & `wsAuth.ts` | Single-use, hashed, TTL-scoped tickets stored in Firestore (`wsTickets`) passed via `Sec-WebSocket-Protocol: ticket.<value>`, rejected if `?token=` is used. | `server/src/websocket/wsAuth.ts`, `server/src/services/voice/wsTicketService.ts`, `server/src/websocket/upgradeHandler.ts` | **Verified** |
| **LLM Cost, Latency & Provider Reliability** | Commits `7d93674`, `94758e8`, `357bf3d` | Centralized `AIGateway` with concurrency limits, per-task RPM/token budgets, request coalescing/caching, Groq→OpenAI fallback, and telemetry. | `server/src/services/ai/aiGateway.ts`, `concurrencyController.ts`, `budgetManager.ts` | **Verified** |
| **Preventing Fabricated Scores on Sparse Answers** | Commit `97b5002` & `reportGenerationService.ts` | `summarizeInterviewEvidence` detects `INSUFFICIENT_EVIDENCE` and suppresses fabricated strengths/weaknesses/scores. | `server/src/services/report/reportGenerationService.ts`, `questionEvaluationService.ts` | **Verified** |
| **Preventing Unauthenticated / Public Blob Exposure** | Commit `822e2dd` & `storageService.ts` | Migrated resumes and recordings to private Supabase buckets with path-traversal checks and 5-minute signed URLs. | `server/src/services/storageService.ts`, `server/src/config/supabaseAdmin.ts` | **Verified** |
| **Safe Execution of Untrusted Candidate Code** | `sandboxRunner.ts` | Ephemeral `python:3.12-alpine` Docker containers with dropped capabilities, read-only rootfs, no network, PID/RAM/CPU/time limits. | `server/src/services/coding/sandboxRunner.ts` | **Verified (Code)** |

---

## 12. Code Quality & Verification Results

All checks below were executed read-only during this audit:

1. **Linter (`npm run lint` / `oxlint`):**
   - **Result:** **0 errors**, 210 warnings across 628 files (185ms). Warnings are primarily unused imports/vars and a React hook lint warning (`useInterviewSession.ts`).
2. **TypeScript Type-Checking:**
   - Frontend (`npx tsc -b --noEmit`): **Passed (0 errors)**.
   - Backend (`cd server && npx tsc --noEmit`): **Passed (0 errors)**.
3. **Backend Test Suite (`cd server && npx vitest run`):**
   - **Result:** **46 / 47 test files passed**, **389 / 392 tests passed** (15.54s).
   - **Failures (3):** All 3 in `server/test-c22.test.ts` (Coding Analytics assertions expected `3`, `1`, `2` attempts but received `6`, `2`, `4`, indicating accumulated/non-isolated Firestore test data in `codingSubmissions`).
4. **Root Test Suite (`npx vitest run`):**
   - **Result:** **65 / 70 test files passed**, **496 / 499 tests passed** (19.41s).
   - **Failures:** Same 3 assertions in `server/test-c22.test.ts`, plus 4 suites (`server/test-c19.test.ts`, `CodingWorkspace.test.tsx`, `InterviewRuntimeVoice.test.tsx`, `SuggestedInterview.test.tsx`) failed to transform due to environment `ENOSPC: no space left on device` in `/var/folders/...` during parallel execution.

---

## 13. Technical Limitations & Gaps

1. **Firestore Rules Not Deployed:** `firestore.rules` is marked `FOR REVIEW ONLY — NOT DEPLOYED` and is not wired into `firebase.json`.
2. **Coding Sandbox Requires Host Docker Socket:** `sandboxRunner.ts` only supports Python (`python:3.12-alpine`) and requires `/var/run/docker.sock`, which is unavailable on standard PaaS dynos like Render.
3. **In-Memory Rate Limiter & Voice Session Map:** `rateLimiter.ts` and active voice sessions (`voiceController.ts`) are process-local in-memory `Map`s, limiting horizontal multi-instance scaling.
4. **`useAppStore.ts` Missing Auth Header:** `src/store/useAppStore.ts` calls `fetch(`${API_BASE_URL}/api/dashboard/${userId}`)` without an `Authorization` header, whereas `dashboardRoutes.ts` enforces `requireAuth()`.
5. **Unused Dependencies:** `@google/genai` and `@google/generative-ai` remain in `server/package.json` despite Groq/OpenAI being the active LLM providers.
6. **Playwright E2E Blocked:** `README.md` notes Playwright tests are disabled due to a Vite 8 / Rolldown path resolution incompatibility.

---

## 14. Part 01 Video Recommendations (Product Story & Problem Solving)

- **Hook:** *"Most mock interview apps give you a static list of questions or a generic chatbot. I built PrepPilot AI to close the loop—from your resume, to a live voice/video interview, to evidence-based scoring and targeted coding practice."*
- **Demo Flow:**
  1. Show the **Dashboard** onboarding funnel (`src/pages/Dashboard.tsx`) to explain the 5-step guided journey.
  2. Upload a PDF in **Resume** (`src/pages/Resume.tsx`) and show the structured ATS breakdown.
  3. Configure a 15/30/45m interview in **Generate** (`src/pages/Generate.tsx`).
  4. Demo the **Voice/Video Interview Studio** (`src/pages/InterviewRuntime.tsx`) showing live Deepgram captions, AI orb/speaking state, and adaptive follow-up.
  5. End on **Interview Report** (`src/pages/InterviewReport.tsx`) & **Coding Workspace** (`src/pages/CodingWorkspace.tsx`) to show the complete feedback loop.

---

## 15. Part 02 Video Recommendations (Full-Stack Architecture & Technical Deep Dive)

- **Architecture Story:** Walk through how Clerk, Firebase Firestore, Supabase Storage, Groq/OpenAI, Deepgram, ElevenLabs, and Docker fit together—and *why* each was chosen for its specific job.
- **3 Engineering Highlights to Emphasize in Interviews:**
  1. **Clerk-to-Firebase Auth Bridge + Signed URLs** (`AuthHandler.tsx` + `authRoutes.ts` + `storageService.ts`).
  2. **Ticket-Based WebSocket Security & Real-Time Voice Turn State Machine** (`upgradeHandler.ts` + `wsAuth.ts` + `conversationalTurnService.ts`).
  3. **Production-Hardened `AIGateway`** (concurrency limits, token budgets, request coalescing, Groq→OpenAI fallback, and `INSUFFICIENT_EVIDENCE` anti-hallucination safeguards).

---

## 16. Video Shot List

| Video Part | Scene | Exact File / Page | What to Show | Explanation |
|---|---|---|---|---|
| **Part 01** | 1. The Problem & Overview | `src/pages/Home.tsx` & `Dashboard.tsx` | Hero + 5-step onboarding tracker | Introduce PrepPilot AI as a closed-loop career prep platform. |
| **Part 01** | 2. Resume-Grounded Setup | `src/pages/Resume.tsx` & `Generate.tsx` | PDF upload → ATS analysis → 15/30/45m setup | Show how the candidate's actual resume shapes the interview. |
| **Part 01** | 3. Live Voice/Video Studio | `src/pages/InterviewRuntime.tsx` | Webcam panel, AI orb, live captions, stage timer | Demonstrate conversational turns and adaptive follow-ups. |
| **Part 01** | 4. Evidence-Based Report | `src/pages/InterviewReport.tsx` | Competency breakdown, strengths/weaknesses, replay | Explain how scores are backed by evidence, not guessed. |
| **Part 01** | 5. Coding & Integrity Mode | `src/pages/CodingWorkspace.tsx` | Monaco editor, test runner, integrity monitor | Show hands-on coding practice with proctoring safeguards. |
| **Part 02** | 6. Full-Stack Architecture | `server/src/index.ts` & `AppRoutes.tsx` | Middleware stack, lazy routes, multi-service diagram | Explain React 19 + Express + Clerk + Firestore + Supabase separation. |
| **Part 02** | 7. Auth & Storage Security | `src/handlers/AuthHandler.tsx`, `authRoutes.ts`, `storageService.ts` | Custom token minting & 5-min signed URLs | Explain how Clerk identity bridges to Firestore and private buckets. |
| **Part 02** | 8. Central AI Gateway | `server/src/services/ai/aiGateway.ts` & `taskConfig.ts` | Concurrency, budgets, caching, Groq→OpenAI fallback | Show how LLM reliability and cost are controlled in production. |
| **Part 02** | 9. Real-Time Voice & WS Auth | `wsAuth.ts`, `deepgramSocket.ts`, `conversationalTurnService.ts` | `Sec-WebSocket-Protocol` ticket + STT/TTS turn loop | Explain secure WebSocket upgrades and low-latency voice turns. |
| **Part 02** | 10. Docker Code Sandbox | `server/src/services/coding/sandboxRunner.ts` | `dockerode` container config (`NetworkDisabled`, `CapDrop`) | Explain how untrusted candidate code is isolated safely. |

---

## 17. Questions That Require Your Personal Input

Because this audit only reports facts verifiable from the repository, please clarify the following for your video script and interview prep:

1. **Production Hosting & Live URLs:** Is the backend currently deployed on Render (and frontend on `preppilot-pi-sandy.vercel.app` as seen in `.env.example`), and how are you handling `sandboxRunner.ts` (Docker) in production?
2. **Gemini vs. Groq/OpenAI History:** Why are `@google/genai` and `@google/generative-ai` still in `server/package.json`—did you originally prototype with Gemini before migrating to Groq + OpenAI for speed/cost?
3. **Personal Motivation & Hardest Bug:** Which bug or architectural pivot (e.g., migrating from public URLs to signed URLs, building the Clerk-Firebase bridge, or stabilizing voice barge-in/silence detection) was the most challenging for you personally?
4. **Future Roadmap:** Do you plan to deploy `firestore.rules`, add multi-language support (Java/C++/JS) to `sandboxRunner.ts`, or replace in-memory rate limiters with Redis?

