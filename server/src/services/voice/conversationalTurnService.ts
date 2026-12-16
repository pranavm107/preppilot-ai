import crypto from 'crypto';
import { db } from '../../config/firebaseAdmin';
import { getStageBudgetsForDuration, Interview, InterviewQuestion } from '../../types/interview';
import { InterviewSession, InterviewSessionState, SessionAnswer } from '../../types/interviewSession';
import {
  ConversationPhase,
  ConversationState,
  ConversationTurnEntry,
  ConversationalTurnRequest,
  ConversationalTurnResponse,
} from '../../types/conversationalInterview';
import { VoiceEvent } from '../../types/voice';
import { getInterviewById } from '../interview/interviewStorageService';
import { getInterviewSessionById, updateInterviewSession } from '../runtime/sessionStorageService';
import { getAnswersBySession, saveSessionAnswer } from '../runtime/answerStorageService';
import { calculateElapsedMs } from '../runtime/sessionTimerService';
import {
  advanceStageState,
  computeTimingSnapshot,
  evaluateStageTransition,
  initializeSessionTiming,
  initializeStageState,
  pauseTiming,
  refreshStageElapsed,
  resolveSessionDurationMs,
  resumeTiming,
} from '../runtime/stageTimingService';
import { logSessionEvent } from '../runtime/eventLogger';
import { processAdaptiveAnswer } from '../adaptive/adaptiveInterviewService';
import { initializeMemory, getMemory, updateMemory } from '../adaptive/conversationMemory';
import { decideNextStageTurn } from '../adaptive/stageDecisionEngine';
import { generateInterviewReport } from '../report/reportGenerationService';
import { aiGateway } from '../ai/aiGateway';
import { TTSService } from './ttsService';
import { getActiveVoiceSession } from '../../controllers/voiceController';

const MAX_FOLLOW_UPS_PER_QUESTION = 2;
const SELF_INTRO_QUESTION_ID = 'q_self_intro';

export interface ConversationalTurnDeps {
  getSession: (sessionId: string) => Promise<InterviewSession | null>;
  updateSession: (sessionId: string, updates: Partial<InterviewSession>) => Promise<void>;
  getInterview: (interviewId: string) => Promise<Interview | null>;
  getAnswers: (sessionId: string) => Promise<SessionAnswer[]>;
  saveAnswer: (answer: SessionAnswer) => Promise<string>;
  getResumeSummary: (resumeId: string, userId: string) => Promise<string | null>;
  classifyReadiness: (transcript: string) => Promise<{ status: 'ready' | 'not_ready' | 'unclear'; reply?: string }>;
  processAdaptive: typeof processAdaptiveAnswer;
  updateConversationMemory: typeof updateMemory;
  getConversationMemory: typeof getMemory;
  initConversationMemory: typeof initializeMemory;
  generateReport: typeof generateInterviewReport;
  synthesizeSpeech: (sessionId: string, text: string) => Promise<Buffer | null>;
  decideStageTurn?: typeof decideNextStageTurn;
}

function normalizeQuestionText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function getQuestionId(q: InterviewQuestion, idx: number): string {
  return q.id || `q_${idx}`;
}

function isDuplicateQuestion(
  candidateText: string,
  askedIds: string[],
  interviewQuestions: InterviewQuestion[],
  history: ConversationTurnEntry[]
): boolean {
  const normalizedCandidate = normalizeQuestionText(candidateText);
  if (!normalizedCandidate) return true;

  for (let i = 0; i < interviewQuestions.length; i++) {
    const q = interviewQuestions[i];
    const qId = getQuestionId(q, i);
    if (askedIds.includes(qId) && normalizeQuestionText(q.question) === normalizedCandidate) {
      return true;
    }
  }
  for (const entry of history) {
    if (entry.role === 'ai' && normalizeQuestionText(entry.text).includes(normalizedCandidate)) {
      return true;
    }
  }
  return false;
}

async function defaultGetResumeSummary(resumeId: string, userId: string): Promise<string | null> {
  if (!resumeId) return null;
  try {
    const snap = await db.collection('resumes').doc(resumeId).get();
    if (!snap.exists) return null;
    const data = snap.data();
    if (!data || data.userId !== userId) return null;
    const sr = data.structuredResume;
    if (!sr) return null;

    const parts: string[] = [];
    if (Array.isArray(sr.skills) && sr.skills.length > 0) {
      parts.push(`Skills: ${sr.skills.slice(0, 12).join(', ')}`);
    }
    if (Array.isArray(sr.experience) && sr.experience.length > 0) {
      const exp = sr.experience
        .slice(0, 3)
        .map((e: { role?: string; title?: string; company?: string }) =>
          [e.role || e.title, e.company].filter(Boolean).join(' at ')
        )
        .filter(Boolean);
      if (exp.length > 0) parts.push(`Experience: ${exp.join('; ')}`);
    }
    if (Array.isArray(sr.projects) && sr.projects.length > 0) {
      const proj = sr.projects
        .slice(0, 3)
        .map((p: { name?: string; title?: string }) => p.name || p.title)
        .filter(Boolean);
      if (proj.length > 0) parts.push(`Projects: ${proj.join(', ')}`);
    }
    if (Array.isArray(sr.education) && sr.education.length > 0) {
      const edu = sr.education
        .slice(0, 2)
        .map((ed: { degree?: string; institution?: string }) =>
          [ed.degree, ed.institution].filter(Boolean).join(' - ')
        )
        .filter(Boolean);
      if (edu.length > 0) parts.push(`Education: ${edu.join('; ')}`);
    }
    return parts.length > 0 ? parts.join(' | ') : null;
  } catch {
    return null;
  }
}

async function defaultClassifyReadiness(
  transcript: string
): Promise<{ status: 'ready' | 'not_ready' | 'unclear'; reply?: string }> {
  const cleaned = transcript.trim().toLowerCase();
  if (!cleaned) {
    return {
      status: 'unclear',
      reply: "I didn't catch that. Take your time and let me know when you're ready to begin.",
    };
  }

  const quickReady = /\b(yes|yeah|yep|yup|sure|ready|let's go|lets go|start|begin|good to go|i am ready|i'm ready|im ready|absolutely|definitely|okay|ok)\b/i;
  const quickNotReady = /\b(no|not yet|wait|hold on|give me a moment|one second|one minute|not ready|nervous)\b/i;

  if (quickNotReady.test(cleaned)) {
    return {
      status: 'not_ready',
      reply: "No problem at all, take a moment to get comfortable. Just say 'I'm ready' whenever you'd like to begin.",
    };
  }
  if (quickReady.test(cleaned)) {
    return { status: 'ready' };
  }

  try {
    const gatewayResult = await aiGateway.executeStructured<{ status?: string; reply?: string }>({
      task: 'READINESS_CLASSIFICATION',
      prompt: `Classify the candidate's response to "How are you doing? Are you ready to begin?"
Candidate said: "${transcript}"
Return JSON only: { "status": "ready" | "not_ready" | "unclear", "reply": "short natural interviewer response if not ready or unclear" }`,
      validator: (data: any) => {
        if (!data || typeof data.status !== 'string') {
          throw new Error('Missing status');
        }
        return data as { status?: string; reply?: string };
      },
    });
    const parsed = gatewayResult.data;
    if (parsed.status === 'ready' || parsed.status === 'not_ready' || parsed.status === 'unclear') {
      return { status: parsed.status, reply: parsed.reply };
    }
  } catch {
    // Fallback to unclear if LLM is unavailable
  }

  return {
    status: 'unclear',
    reply: "I want to make sure you're all set before we start. Are you ready to begin the interview?",
  };
}

const sharedTtsService = new TTSService();

async function defaultSynthesizeSpeech(sessionId: string, text: string): Promise<Buffer | null> {
  if (!text.trim()) return null;
  const activeVoice = getActiveVoiceSession(sessionId);
  if (activeVoice) {
    return activeVoice.speak(text);
  }
  return sharedTtsService.generateAudio(text);
}

const defaultDeps: ConversationalTurnDeps = {
  getSession: getInterviewSessionById,
  updateSession: updateInterviewSession,
  getInterview: getInterviewById,
  getAnswers: getAnswersBySession,
  saveAnswer: saveSessionAnswer,
  getResumeSummary: defaultGetResumeSummary,
  classifyReadiness: defaultClassifyReadiness,
  processAdaptive: processAdaptiveAnswer,
  updateConversationMemory: updateMemory,
  getConversationMemory: getMemory,
  initConversationMemory: initializeMemory,
  generateReport: generateInterviewReport,
  synthesizeSpeech: defaultSynthesizeSpeech,
};

async function safeSynthesize(
  deps: ConversationalTurnDeps,
  sessionId: string,
  text: string
): Promise<{ audioBase64: string | null; ttsAvailable: boolean }> {
  try {
    const buffer = await deps.synthesizeSpeech(sessionId, text);
    if (buffer && buffer.length > 0) {
      return { audioBase64: buffer.toString('base64'), ttsAvailable: true };
    }
    return { audioBase64: null, ttsAvailable: false };
  } catch {
    return { audioBase64: null, ttsAvailable: false };
  }
}

async function saveAnswerIdempotent(
  deps: ConversationalTurnDeps,
  session: InterviewSession,
  questionId: string,
  answerText: string,
  startTime?: string,
  wordCount?: number
): Promise<{ saved: boolean; durationMs: number }> {
  const existing = await deps.getAnswers(session.id);
  const duplicate = existing.find(
    (a) => a.questionId === questionId && a.answerText.trim() === answerText.trim()
  );
  if (duplicate) {
    return { saved: false, durationMs: duplicate.durationMs };
  }

  const end = new Date().toISOString();
  const start = startTime || new Date(Date.now() - 5000).toISOString();
  const durationMs = Math.max(1000, calculateElapsedMs(start, end));
  const computedWords = wordCount ?? answerText.trim().split(/\s+/).filter(Boolean).length;

  const answer: SessionAnswer = {
    id: `answer_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
    sessionId: session.id,
    questionId,
    answerText: answerText.trim(),
    startTime: start,
    endTime: end,
    durationMs,
    wordCount: computedWords,
    questionIndex: Math.max(0, session.progress.currentQuestionIndex),
    ...(session.stageState?.currentStageId ? { stageId: session.stageState.currentStageId } : {}),
    createdAt: end,
    updatedAt: end,
  };

  await deps.saveAnswer(answer);
  session.metrics.questionsAnswered += 1;
  session.metrics.activeDurationMs += durationMs;
  session.metrics.averageAnswerDurationMs =
    session.metrics.activeDurationMs / Math.max(1, session.metrics.questionsAnswered);

  return { saved: true, durationMs };
}

function buildResponse(
  session: InterviewSession,
  state: ConversationState,
  interview: Interview,
  tts: { audioBase64: string | null; ttsAvailable: boolean },
  options: { reportPending?: boolean; idempotentReplay?: boolean } = {}
): ConversationalTurnResponse {
  const totalQuestions = interview.questions.length;
  const currentIdx = Math.max(0, session.progress.currentQuestionIndex);

  return {
    sessionId: session.id,
    phase: state.phase,
    aiText: state.lastAiText,
    audioBase64: tts.audioBase64,
    ttsAvailable: tts.ttsAvailable,
    currentQuestion: state.currentQuestionText
      ? {
          id: state.currentQuestionId || `q_${currentIdx}`,
          question: state.currentQuestionText,
          isFollowUp: state.currentQuestionIsFollowUp,
          index: currentIdx,
          total: totalQuestions,
        }
      : null,
    progress: {
      questionsAsked: state.askedQuestionIds.filter((id) => id !== SELF_INTRO_QUESTION_ID).length,
      totalQuestions,
      isComplete: state.phase === 'COMPLETED',
    },
    reportPending: options.reportPending ?? false,
    idempotentReplay: options.idempotentReplay ?? false,
    ...(session.timing ? { timing: session.timing } : {}),
    ...(session.stageState ? { stageState: session.stageState } : {}),
    session,
  };
}

function appendHistory(
  state: ConversationState,
  role: 'ai' | 'candidate',
  phase: ConversationPhase,
  text: string,
  turnId: string,
  questionId?: string,
  isFollowUp?: boolean
) {
  state.history.push({
    turnId,
    role,
    phase,
    ...(state.currentStageId ? { stageId: state.currentStageId } : {}),
    text,
    ...(questionId !== undefined ? { questionId } : {}),
    ...(isFollowUp !== undefined ? { isFollowUp } : {}),
    timestamp: new Date().toISOString(),
  });
  // Bound history to last 60 entries to keep Firestore document compact
  if (state.history.length > 60) {
    state.history = state.history.slice(-60);
  }
}

export async function processConversationalTurn(
  sessionId: string,
  userId: string,
  request: ConversationalTurnRequest,
  candidateDisplayName?: string,
  deps: ConversationalTurnDeps = defaultDeps
): Promise<ConversationalTurnResponse> {
  const session = await deps.getSession(sessionId);
  if (!session) {
    throw new Error('SESSION_NOT_FOUND');
  }
  if (session.userId !== userId) {
    throw new Error('FORBIDDEN');
  }

  const interview = await deps.getInterview(session.interviewId);
  if (!interview) {
    throw new Error('INTERVIEW_NOT_FOUND');
  }

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const turnId = request.turnId || `turn_${nowMs}_${crypto.randomUUID().slice(0, 6)}`;
  const stagePlan =
    session.stagePlan ||
    interview.stagePlan ||
    getStageBudgetsForDuration(interview.settings?.durationMinutes || (interview as any).duration);
  const targetDurationMs = resolveSessionDurationMs(session, interview);
  const activeVoice = getActiveVoiceSession(sessionId);

  let state: ConversationState = session.conversationState || {
    phase: 'PREPARING',
    currentStageId: stagePlan[0]?.stageId || 'WELCOME_INTRO',
    currentQuestionId: null,
    currentQuestionText: null,
    currentQuestionIsFollowUp: false,
    askedQuestionIds: [],
    followUpCountForCurrentQuestion: 0,
    lastAiText: '',
    history: [],
    updatedAt: now,
  };

  if (!session.timing) {
    session.timing = initializeSessionTiming(targetDurationMs, nowMs);
  } else if (request.action !== 'PAUSE' && request.action !== 'RESUME') {
    session.timing = computeTimingSnapshot(
      session.timing,
      state.phase === 'PAUSED' || session.state === InterviewSessionState.PAUSED,
      nowMs
    );
  }

  if (!session.stageState) {
    session.stageState = initializeStageState(stagePlan, nowMs);
  } else {
    session.stageState = refreshStageElapsed(session.stageState, nowMs);
  }
  state.currentStageId = session.stageState.currentStageId;

  if (
    session.timing.remainingMs <= session.timing.wrapUpThresholdMs &&
    !session.timing.wrapUpTriggeredAt &&
    state.phase !== 'COMPLETED'
  ) {
    session.timing.wrapUpTriggeredAt = now;
    activeVoice?.emit(VoiceEvent.TIME_WARNING, {
      remainingMs: session.timing.remainingMs,
      message: 'Approaching the end of the interview — wrapping up shortly.',
    });
  }

  // Idempotent replay check for duplicate turnId (except REPEAT)
  if (
    request.action !== 'REPEAT' &&
    request.turnId &&
    state.lastProcessedTurnId === request.turnId &&
    state.lastAiText
  ) {
    const tts = await safeSynthesize(deps, sessionId, state.lastAiText);
    return buildResponse(session, state, interview, tts, { idempotentReplay: true });
  }

  // Handle REPEAT without mutating progression
  if (request.action === 'REPEAT') {
    const textToSpeak = state.lastAiText || state.currentQuestionText || 'Let us continue when you are ready.';
    const tts = await safeSynthesize(deps, sessionId, textToSpeak);
    return buildResponse(session, state, interview, tts);
  }

  // Handle PAUSE
  if (request.action === 'PAUSE') {
    if (state.phase !== 'PAUSED' && state.phase !== 'COMPLETED') {
      session.timing = pauseTiming(session.timing, nowMs);
      state.previousPhase = state.phase;
      state.phase = 'PAUSED';
      state.updatedAt = now;
      state.lastProcessedTurnId = turnId;
      session.state = InterviewSessionState.PAUSED;
      session.conversationState = state;
      session.updatedAt = now;
      await deps.updateSession(sessionId, {
        state: session.state,
        timing: session.timing,
        stageState: session.stageState,
        conversationState: state,
        updatedAt: now,
      });
      activeVoice?.emit(VoiceEvent.SESSION_PAUSED, { timing: session.timing });
    }
    return buildResponse(session, state, interview, { audioBase64: null, ttsAvailable: false });
  }

  // Handle RESUME
  if (request.action === 'RESUME') {
    if (state.phase === 'PAUSED') {
      session.timing = resumeTiming(session.timing, nowMs);
      state.phase = state.previousPhase || 'NEXT_QUESTION';
      delete state.previousPhase;
      state.updatedAt = now;
      state.lastProcessedTurnId = turnId;
      session.state = InterviewSessionState.STARTED;
      session.conversationState = state;
      session.updatedAt = now;
      await deps.updateSession(sessionId, {
        state: session.state,
        timing: session.timing,
        stageState: session.stageState,
        conversationState: state,
        updatedAt: now,
      });
      activeVoice?.emit(VoiceEvent.SESSION_RESUMED, { timing: session.timing });
    }
    const tts = await safeSynthesize(deps, sessionId, state.lastAiText);
    return buildResponse(session, state, interview, tts);
  }

  // Handle INIT (including recovery when session already initialized)
  if (request.action === 'INIT') {
    if (session.conversationState && state.phase !== 'PREPARING' && state.lastAiText) {
      const tts = await safeSynthesize(deps, sessionId, state.lastAiText);
      return buildResponse(session, state, interview, tts, { idempotentReplay: true });
    }

    const namePart = candidateDisplayName?.trim() ? `, ${candidateDisplayName.trim()}` : '';
    const companyPart = interview.company ? ` at ${interview.company}` : '';
    const greeting = `Hello${namePart}! Welcome to your interview for the ${interview.role} position${companyPart}. I'm your AI interviewer today. How are you doing? Are you ready to begin?`;

    state = {
      phase: 'WAITING_FOR_READY',
      currentQuestionId: null,
      currentQuestionText: null,
      currentQuestionIsFollowUp: false,
      askedQuestionIds: [],
      followUpCountForCurrentQuestion: 0,
      lastAiText: greeting,
      lastProcessedTurnId: turnId,
      history: [],
      updatedAt: now,
    };
    appendHistory(state, 'ai', 'WELCOME', greeting, turnId);

    session.state = InterviewSessionState.STARTED;
    session.startedAt = session.startedAt || now;
    session.timing = initializeSessionTiming(targetDurationMs, nowMs);
    session.stageState = initializeStageState(stagePlan, nowMs);
    session.stagePlan = stagePlan;
    state.currentStageId = session.stageState.currentStageId;
    session.conversationState = state;
    session.updatedAt = now;

    await deps.updateSession(sessionId, {
      state: session.state,
      startedAt: session.startedAt,
      timing: session.timing,
      stageState: session.stageState,
      stagePlan: session.stagePlan,
      conversationState: state,
      updatedAt: now,
    });
    await logSessionEvent(sessionId, 'Voice Conversation Initialized').catch(() => {});

    const tts = await safeSynthesize(deps, sessionId, greeting);
    return buildResponse(session, state, interview, tts);
  }

  // Handle END or already COMPLETED
  if (request.action === 'END' || state.phase === 'COMPLETED') {
    if (state.phase !== 'COMPLETED') {
      const closing = `Thank you for your time today! We've covered all the areas for your ${interview.role} interview. Your responses are being evaluated and your detailed report will be ready shortly.`;
      state.phase = 'COMPLETED';
      state.lastAiText = closing;
      state.lastProcessedTurnId = turnId;
      state.updatedAt = now;
      appendHistory(state, 'ai', 'COMPLETED', closing, turnId);

      session.state = InterviewSessionState.COMPLETED;
      session.completedAt = session.completedAt || now;
      session.progress.isComplete = true;
      session.metrics.totalDurationMs = session.startedAt
        ? calculateElapsedMs(session.startedAt, session.completedAt)
        : session.metrics.activeDurationMs;
      session.conversationState = state;
      session.updatedAt = now;

      await deps.updateSession(sessionId, {
        state: session.state,
        completedAt: session.completedAt,
        progress: session.progress,
        metrics: session.metrics,
        timing: session.timing,
        stageState: session.stageState,
        conversationState: state,
        updatedAt: now,
      });
      activeVoice?.emit(VoiceEvent.INTERVIEW_COMPLETED, { sessionId });
    }

    let reportPending = false;
    try {
      await deps.generateReport(session, interview);
    } catch {
      reportPending = true;
    }

    const tts = await safeSynthesize(deps, sessionId, state.lastAiText);
    return buildResponse(session, state, interview, tts, { reportPending });
  }

  // Handle USER_RESPONSE based on authoritative server phase
  const transcript = (request.transcript || '').trim();
  if (request.action === 'USER_RESPONSE') {
    getActiveVoiceSession(sessionId)?.clearTranscript();
  }

  if (state.phase === 'WAITING_FOR_READY') {
    if (transcript) {
      appendHistory(state, 'candidate', 'WAITING_FOR_READY', transcript, turnId);
    }
    const readiness = await deps.classifyReadiness(transcript);

    if (readiness.status !== 'ready') {
      const reply =
        readiness.reply ||
        "No rush at all. Let me know whenever you're ready to begin the interview.";
      state.lastAiText = reply;
      state.lastProcessedTurnId = turnId;
      state.updatedAt = now;
      appendHistory(state, 'ai', 'WAITING_FOR_READY', reply, turnId);

      session.conversationState = state;
      session.updatedAt = now;
      await deps.updateSession(sessionId, { conversationState: state, updatedAt: now });

      const tts = await safeSynthesize(deps, sessionId, reply);
      return buildResponse(session, state, interview, tts);
    }

    // Transition to SELF_INTRO
    const selfIntroPrompt =
      "Great! Let's get started. Could you introduce yourself and walk me through your background?";
    state.phase = 'SELF_INTRO';
    state.currentQuestionId = SELF_INTRO_QUESTION_ID;
    state.currentQuestionText = selfIntroPrompt;
    state.currentQuestionIsFollowUp = false;
    state.lastAiText = selfIntroPrompt;
    state.lastProcessedTurnId = turnId;
    state.updatedAt = now;
    appendHistory(state, 'ai', 'SELF_INTRO', selfIntroPrompt, turnId, SELF_INTRO_QUESTION_ID);

    session.conversationState = state;
    session.updatedAt = now;
    await deps.updateSession(sessionId, { conversationState: state, updatedAt: now });

    const tts = await safeSynthesize(deps, sessionId, selfIntroPrompt);
    return buildResponse(session, state, interview, tts);
  }

  // Silence handling during active question phases
  if (!transcript) {
    const gentlePrompt =
      'I did not catch a response yet. Take your time, and go ahead whenever you are ready.';
    state.lastAiText = gentlePrompt;
    state.lastProcessedTurnId = turnId;
    state.updatedAt = now;
    session.conversationState = state;
    session.updatedAt = now;
    await deps.updateSession(sessionId, { conversationState: state, updatedAt: now });

    const tts = await safeSynthesize(deps, sessionId, gentlePrompt);
    return buildResponse(session, state, interview, tts);
  }

  if (state.phase === 'SELF_INTRO') {
    appendHistory(state, 'candidate', 'SELF_INTRO', transcript, turnId, SELF_INTRO_QUESTION_ID);
    await saveAnswerIdempotent(
      deps,
      session,
      SELF_INTRO_QUESTION_ID,
      transcript,
      request.answerStartTime,
      request.wordCount
    );

    const existingMem = await deps.getConversationMemory(sessionId);
    if (!existingMem) {
      await deps.initConversationMemory(sessionId, [], { targetRole: interview.role });
    }
    await deps.updateConversationMemory(
      sessionId,
      SELF_INTRO_QUESTION_ID,
      state.currentQuestionText || 'Introduce yourself',
      transcript,
      75
    ).catch(() => {});

    const nextIdx = interview.questions.findIndex((q, idx) => !state.askedQuestionIds.includes(getQuestionId(q, idx)));
    if (nextIdx === -1) {
      // No generated questions — complete gracefully
      return processConversationalTurn(sessionId, userId, { action: 'END', turnId: `${turnId}_end` }, candidateDisplayName, deps);
    }

    const nextQ = interview.questions[nextIdx];
    const nextQId = getQuestionId(nextQ, nextIdx);
    const qIdx = nextIdx;
    const aiText = `Thank you for sharing your background. Let's dive into our first question. ${nextQ.question}`;

    // Advance stage from WELCOME_INTRO -> RESUME_DEEP_DIVE
    if (session.stageState && session.stageState.currentStageId === 'WELCOME_INTRO' && stagePlan.length > 1) {
      session.stageState = advanceStageState(
        session.stageState,
        stagePlan,
        stagePlan[1].stageId,
        'EVIDENCE_MET',
        nowMs
      );
      state.currentStageId = session.stageState.currentStageId;
      activeVoice?.emit(VoiceEvent.STAGE_CHANGED, { stageState: session.stageState });
    }

    state.phase = 'NEXT_QUESTION';
    state.currentQuestionId = nextQId;
    state.currentQuestionText = nextQ.question;
    state.currentQuestionIsFollowUp = false;
    state.askedQuestionIds = Array.from(new Set([...state.askedQuestionIds, nextQId]));
    state.followUpCountForCurrentQuestion = 0;
    state.lastAiText = aiText;
    state.lastProcessedTurnId = turnId;
    state.updatedAt = now;
    appendHistory(state, 'ai', 'NEXT_QUESTION', aiText, turnId, nextQ.id, false);

    session.progress.currentQuestionIndex = qIdx;
    session.conversationState = state;
    session.updatedAt = now;
    await deps.updateSession(sessionId, {
      progress: session.progress,
      metrics: session.metrics,
      timing: session.timing,
      stageState: session.stageState,
      conversationState: state,
      updatedAt: now,
    });

    const tts = await safeSynthesize(deps, sessionId, aiText);
    return buildResponse(session, state, interview, tts);
  }

  // Active question or follow-up phase
  const activeQId = state.currentQuestionId || `q_${Math.max(0, session.progress.currentQuestionIndex)}`;
  const activeQText = state.currentQuestionText || interview.questions[session.progress.currentQuestionIndex]?.question || '';

  appendHistory(state, 'candidate', state.phase, transcript, turnId, activeQId, state.currentQuestionIsFollowUp);
  const { durationMs } = await saveAnswerIdempotent(
    deps,
    session,
    activeQId,
    transcript,
    request.answerStartTime,
    request.wordCount
  );

  // Load resume summary (only if resume belongs to user)
  const resumeSummary = interview.resumeId
    ? await deps.getResumeSummary(interview.resumeId, userId)
    : null;

  const remainingEntries = interview.questions
    .map((q, idx) => ({ q, idx, id: getQuestionId(q, idx) }))
    .filter((item) => !state.askedQuestionIds.includes(item.id));
  const settingsSkills = (interview.settings as unknown as { skills?: string[] })?.skills || [];
  const expectedSkills = [
    ...settingsSkills,
    ...(resumeSummary ? [`Resume Context: ${resumeSummary}`] : []),
  ];

  let followUpQuestion: string | null = null;
  if (state.followUpCountForCurrentQuestion < MAX_FOLLOW_UPS_PER_QUESTION) {
    try {
      const adaptiveResult = await deps.processAdaptive({
        sessionId,
        questionId: activeQId,
        questionText: activeQText,
        answerText: transcript,
        remainingQuestions: remainingEntries.length,
        durationMs,
        remainingTimeMs: 30 * 60 * 1000,
        targetRole: interview.role,
        expectedSkills,
      });

      if (
        adaptiveResult.followUp?.shouldGenerate &&
        adaptiveResult.followUp.question &&
        !isDuplicateQuestion(
          adaptiveResult.followUp.question,
          state.askedQuestionIds,
          interview.questions,
          state.history
        )
      ) {
        followUpQuestion = adaptiveResult.followUp.question;
      }
    } catch {
      // If adaptive follow-up fails (e.g., Groq quota), fall back cleanly to next generated question
      followUpQuestion = null;
    }
  }

  if (followUpQuestion) {
    const followUpId = `q_followup_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    state.phase = 'FOLLOW_UP';
    state.currentQuestionId = followUpId;
    state.currentQuestionText = followUpQuestion;
    state.currentQuestionIsFollowUp = true;
    state.askedQuestionIds = Array.from(new Set([...state.askedQuestionIds, followUpId]));
    state.followUpCountForCurrentQuestion += 1;
    state.lastAiText = followUpQuestion;
    state.lastProcessedTurnId = turnId;
    state.updatedAt = now;
    appendHistory(state, 'ai', 'FOLLOW_UP', followUpQuestion, turnId, followUpId, true);

    session.conversationState = state;
    session.updatedAt = now;
    await deps.updateSession(sessionId, {
      metrics: session.metrics,
      timing: session.timing,
      stageState: session.stageState,
      conversationState: state,
      updatedAt: now,
    });

    const tts = await safeSynthesize(deps, sessionId, followUpQuestion);
    return buildResponse(session, state, interview, tts);
  }

  // Evaluate soft stage transition & progressive stage questioning
  const turnCountInStage = state.history.filter(
    (h) => h.role === 'candidate' && h.stageId === session.stageState?.currentStageId
  ).length;
  const stageTransition = evaluateStageTransition({
    stageState: session.stageState,
    stagePlan,
    timing: session.timing,
    turnCountInStage,
    nowMs,
  });

  if (stageTransition.shouldTransition && stageTransition.nextStageId) {
    session.stageState = advanceStageState(
      session.stageState,
      stagePlan,
      stageTransition.nextStageId,
      stageTransition.reason || 'TIME_BUDGET_SOFT_CAP',
      nowMs
    );
    state.currentStageId = session.stageState.currentStageId;
    activeVoice?.emit(VoiceEvent.STAGE_CHANGED, {
      stageState: session.stageState,
      skippedStages: stageTransition.skippedStages,
    });
  }

  const nextEntry = remainingEntries[0];
  const isStagePlanned = Boolean(interview.stagePlan || deps.decideStageTurn);
  const shouldGenerateProgressive =
    isStagePlanned &&
    (stageTransition.shouldTransition ||
      (!nextEntry &&
        session.stageState.currentStageId !== 'CANDIDATE_QA_OUTRO' &&
        session.timing.remainingMs > session.timing.wrapUpThresholdMs));

  if (shouldGenerateProgressive) {
    const decideFn = deps.decideStageTurn || decideNextStageTurn;
    const decision = await decideFn({
      userId,
      targetRole: interview.role,
      targetCompany: interview.company,
      experienceLevel: interview.settings?.candidateExperienceLevel || 'Mid',
      jobDescription: interview.settings?.jobDescription || null,
      resumeSummary,
      currentStageId: session.stageState.currentStageId,
      nextStageId: stageTransition.nextStageId,
      shouldTransitionStage: stageTransition.shouldTransition,
      remainingTimeMs: session.timing.remainingMs,
      currentQuestionText: activeQText,
      candidateAnswer: transcript,
      followUpCountForCurrentQuestion: state.followUpCountForCurrentQuestion,
      maxFollowUpsPerQuestion: MAX_FOLLOW_UPS_PER_QUESTION,
      recentHistory: state.history,
      seedQuestionFallback: nextEntry?.q.question || null,
      askedTexts: [
        ...state.history.filter((h) => h.role === 'ai').map((h) => h.text),
        ...interview.questions
          .filter((q, idx) => state.askedQuestionIds.includes(getQuestionId(q, idx)))
          .map((q) => q.question),
      ],
    });

    const progId = nextEntry && decision.usedFallback
      ? nextEntry.id
      : `q_stage_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    state.phase = 'NEXT_QUESTION';
    state.currentQuestionId = progId;
    state.currentQuestionText = decision.questionOnly;
    state.currentQuestionIsFollowUp = false;
    state.askedQuestionIds = Array.from(new Set([...state.askedQuestionIds, progId]));
    state.followUpCountForCurrentQuestion = 0;
    state.lastAiText = decision.spokenResponse;
    state.lastProcessedTurnId = turnId;
    state.updatedAt = now;
    appendHistory(state, 'ai', 'NEXT_QUESTION', decision.spokenResponse, turnId, progId, false);

    if (nextEntry && decision.usedFallback) {
      session.progress.currentQuestionIndex = nextEntry.idx;
    }
    session.conversationState = state;
    session.updatedAt = now;
    await deps.updateSession(sessionId, {
      progress: session.progress,
      metrics: session.metrics,
      timing: session.timing,
      stageState: session.stageState,
      conversationState: state,
      updatedAt: now,
    });

    const tts = await safeSynthesize(deps, sessionId, decision.spokenResponse);
    return buildResponse(session, state, interview, tts);
  }

  // Advance to next unasked generated question
  if (nextEntry) {
    const nextQ = nextEntry.q;
    const nextIdx = nextEntry.idx;
    const nextQId = nextEntry.id;
    const aiText = `Got it, thank you. Moving on to the next question. ${nextQ.question}`;

    state.phase = 'NEXT_QUESTION';
    state.currentQuestionId = nextQId;
    state.currentQuestionText = nextQ.question;
    state.currentQuestionIsFollowUp = false;
    state.askedQuestionIds = Array.from(new Set([...state.askedQuestionIds, nextQId]));
    state.followUpCountForCurrentQuestion = 0;
    state.lastAiText = aiText;
    state.lastProcessedTurnId = turnId;
    state.updatedAt = now;
    appendHistory(state, 'ai', 'NEXT_QUESTION', aiText, turnId, nextQ.id, false);

    session.progress.currentQuestionIndex = nextIdx;
    session.conversationState = state;
    session.updatedAt = now;
    await deps.updateSession(sessionId, {
      progress: session.progress,
      metrics: session.metrics,
      timing: session.timing,
      stageState: session.stageState,
      conversationState: state,
      updatedAt: now,
    });

    const tts = await safeSynthesize(deps, sessionId, aiText);
    return buildResponse(session, state, interview, tts);
  }

  // All questions completed
  const closing = `Thank you for your thoughtful answers today! That wraps up our ${interview.role} interview. I'm finalizing your evaluation report now.`;
  state.phase = 'COMPLETED';
  state.currentQuestionId = null;
  state.currentQuestionText = null;
  state.currentQuestionIsFollowUp = false;
  state.lastAiText = closing;
  state.lastProcessedTurnId = turnId;
  state.updatedAt = now;
  appendHistory(state, 'ai', 'COMPLETED', closing, turnId);

  session.state = InterviewSessionState.COMPLETED;
  session.completedAt = now;
  session.progress.isComplete = true;
  session.metrics.totalDurationMs = session.startedAt
    ? calculateElapsedMs(session.startedAt, now)
    : session.metrics.activeDurationMs;
  session.conversationState = state;
  session.updatedAt = now;

  await deps.updateSession(sessionId, {
    state: session.state,
    completedAt: session.completedAt,
    progress: session.progress,
    metrics: session.metrics,
    timing: session.timing,
    stageState: session.stageState,
    conversationState: state,
    updatedAt: now,
  });
  activeVoice?.emit(VoiceEvent.INTERVIEW_COMPLETED, { sessionId });
  await logSessionEvent(sessionId, 'Voice Interview Completed').catch(() => {});

  let reportPending = false;
  try {
    await deps.generateReport(session, interview);
  } catch {
    reportPending = true;
  }

  const tts = await safeSynthesize(deps, sessionId, closing);
  return buildResponse(session, state, interview, tts, { reportPending });
}
