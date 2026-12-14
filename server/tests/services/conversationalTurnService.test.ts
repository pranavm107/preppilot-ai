import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processConversationalTurn, ConversationalTurnDeps } from '../../src/services/voice/conversationalTurnService';
import { InterviewSession, InterviewSessionState, SessionAnswer } from '../../src/types/interviewSession';
import { Interview } from '../../src/types/interview';

function createMockSession(overrides: Partial<InterviewSession> = {}): InterviewSession {
  return {
    id: 'session_1',
    interviewId: 'interview_1',
    userId: 'user_owner',
    state: InterviewSessionState.CREATED,
    progress: {
      currentQuestionIndex: 0,
      totalQuestions: 2,
      isComplete: false,
    },
    metrics: {
      totalDurationMs: 0,
      activeDurationMs: 0,
      pausedDurationMs: 0,
      questionsAnswered: 0,
      questionsSkipped: 0,
      averageAnswerDurationMs: 0,
    },
    settings: {
      allowSkip: true,
      allowPause: true,
    },
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...overrides,
  };
}

function createMockInterview(overrides: Partial<Interview> = {}): Interview {
  return {
    id: 'interview_1',
    userId: 'user_owner',
    company: 'PrepPilot Labs',
    role: 'Senior Backend Engineer',
    interviewType: 'Technical',
    experienceLevel: 'Senior',
    status: 'In Progress',
    duration: 30,
    totalQuestions: 2,
    completedQuestions: 0,
    score: null,
    currentQuestion: 1,
    elapsedSeconds: 0,
    resumeId: 'resume_1',
    questions: [
      {
        id: 'q_1',
        question: 'How do you design an idempotent payment API?',
        expectedTopics: ['idempotency keys', 'transactions'],
        skillsEvaluated: ['System Design'],
        followUps: [],
        difficulty: 'MEDIUM',
        type: 'TECHNICAL',
        section: 'ROLE',
      },
      {
        id: 'q_2',
        question: 'Tell me about a time you resolved a production outage.',
        expectedTopics: ['root cause', 'incident response'],
        skillsEvaluated: ['Problem Solving'],
        followUps: [],
        difficulty: 'MEDIUM',
        type: 'BEHAVIORAL',
        section: 'BEHAVIORAL',
      },
    ],
    settings: {
      targetRole: 'Senior Backend Engineer',
      targetCompany: 'PrepPilot Labs',
      interviewType: 'Technical',
      difficulty: 'Medium',
      candidateExperienceLevel: 'Senior',
      skills: ['Node.js', 'PostgreSQL'],
    },
    metadata: {
      createdAt: '2026-12-13T10:00:00.000Z',
      promptVersion: 'v1',
      plannerVersion: 'v1',
      resumeHash: 'hash_1',
    },
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...overrides,
  };
}

describe('ConversationalTurnService - Server-Owned Voice Interview State Machine', () => {
  let sessionStore: InterviewSession;
  let answersStore: SessionAnswer[];
  let interviewStore: Interview;
  let deps: ConversationalTurnDeps;

  beforeEach(() => {
    sessionStore = createMockSession();
    answersStore = [];
    interviewStore = createMockInterview();

    deps = {
      getSession: vi.fn(async (id) => (id === sessionStore.id ? sessionStore : null)),
      updateSession: vi.fn(async (_id, updates) => {
        const hasUndefinedDeep = (val: unknown): boolean => {
          if (val === undefined) return true;
          if (Array.isArray(val)) return val.some(hasUndefinedDeep);
          if (val && typeof val === 'object') return Object.values(val).some(hasUndefinedDeep);
          return false;
        };
        if (hasUndefinedDeep(updates)) {
          throw new Error('Unsupported field value: undefined');
        }
        sessionStore = { ...sessionStore, ...updates };
      }),
      getInterview: vi.fn(async (id) => (id === interviewStore.id ? interviewStore : null)),
      getAnswers: vi.fn(async () => answersStore),
      saveAnswer: vi.fn(async (answer) => {
        answersStore.push(answer);
        return answer.id;
      }),
      getResumeSummary: vi.fn(async () => 'Skills: Node.js, TypeScript, Redis | Projects: Distributed Queue'),
      classifyReadiness: vi.fn(async (text) => {
        if (/not ready|wait/i.test(text)) {
          return { status: 'not_ready', reply: 'Take your time. Let me know when you are ready.' };
        }
        if (/yes|ready/i.test(text)) {
          return { status: 'ready' };
        }
        return { status: 'unclear', reply: 'Are you ready to begin?' };
      }),
      processAdaptive: vi.fn(async () => ({
        difficulty: 'Medium',
        personality: 'Friendly',
        decision: { decision: 'NEXT_QUESTION', reason: 'Good', evidence: [] },
        liveEvaluation: { score: 85, strengths: ['Clear'], weaknesses: [], clarityScore: 85, depthScore: 80, relevanceScore: 90, structureScore: 85, confidenceScore: 85, summary: 'Strong' },
        followUp: { shouldGenerate: false, question: null, category: 'Clarification', reason: 'Complete', priority: 'LOW', estimatedDifficulty: 'Medium', score: 85 },
        remainingQuestions: 1,
        remainingTimeMs: 100000,
        confidence: 85,
      })) as any,
      updateConversationMemory: vi.fn(async () => ({} as any)),
      getConversationMemory: vi.fn(async () => null),
      initConversationMemory: vi.fn(async () => ({} as any)),
      generateReport: vi.fn(async () => ({} as any)),
      synthesizeSpeech: vi.fn(async () => Buffer.from('fake-mp3')),
    };
  });

  it('enforces session ownership and rejects non-owners', async () => {
    await expect(
      processConversationalTurn('session_1', 'other_user', { action: 'INIT' }, 'Alex', deps)
    ).rejects.toThrow('FORBIDDEN');
  });

  it('runs full server-owned flow: INIT -> WAITING_FOR_READY -> SELF_INTRO -> NEXT_QUESTION -> FOLLOW_UP -> COMPLETED', async () => {
    // 1. INIT
    const initRes = await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't1' }, 'Pranav', deps);
    expect(initRes.phase).toBe('WAITING_FOR_READY');
    expect(initRes.aiText).toContain('Pranav');
    expect(initRes.aiText).toContain('Senior Backend Engineer');
    expect(initRes.aiText).toContain('PrepPilot Labs');
    expect(initRes.ttsAvailable).toBe(true);
    expect(initRes.audioBase64).toBe(Buffer.from('fake-mp3').toString('base64'));

    // 2. Not ready response stays in WAITING_FOR_READY
    const notReadyRes = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'Wait one second please', turnId: 't2' },
      'Pranav',
      deps
    );
    expect(notReadyRes.phase).toBe('WAITING_FOR_READY');

    // 3. Ready response transitions to SELF_INTRO
    const readyRes = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'Yes, I am ready', turnId: 't3' },
      'Pranav',
      deps
    );
    expect(readyRes.phase).toBe('SELF_INTRO');
    expect(readyRes.aiText).toContain('introduce yourself');

    // 4. Self-intro response saves answer and asks first generated question (q_1)
    const introRes = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'I am a backend engineer with 5 years of Node.js experience.', turnId: 't4' },
      'Pranav',
      deps
    );
    expect(introRes.phase).toBe('NEXT_QUESTION');
    expect(introRes.currentQuestion?.id).toBe('q_1');
    expect(answersStore.some((a) => a.questionId === 'q_self_intro')).toBe(true);

    // 5. Answer to q_1 triggers contextual follow-up
    (deps.processAdaptive as any).mockResolvedValueOnce({
      difficulty: 'Medium',
      personality: 'Friendly',
      decision: { decision: 'FOLLOW_UP', reason: 'Probe Redis lock', evidence: [] },
      liveEvaluation: { score: 72, strengths: [], weaknesses: [], clarityScore: 70, depthScore: 65, relevanceScore: 80, structureScore: 75, confidenceScore: 70, summary: 'Needs depth' },
      followUp: {
        shouldGenerate: true,
        question: 'How would you handle idempotency key expiration under high concurrency?',
        category: 'Technical Deep Dive',
        reason: 'Missing concurrency detail',
        priority: 'HIGH',
        estimatedDifficulty: 'Medium',
        score: 72,
      },
      remainingQuestions: 1,
      remainingTimeMs: 100000,
      confidence: 72,
    });

    const q1Res = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'I use an idempotency key header stored in Redis.', turnId: 't5' },
      'Pranav',
      deps
    );
    expect(q1Res.phase).toBe('FOLLOW_UP');
    expect(q1Res.currentQuestion?.isFollowUp).toBe(true);
    expect(q1Res.currentQuestion?.question).toContain('idempotency key expiration');
    expect(deps.getResumeSummary).toHaveBeenCalledWith('resume_1', 'user_owner');

    // 6. Answer to follow-up advances to q_2
    const followUpRes = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'I would use atomic SETNX with a 24-hour TTL.', turnId: 't6' },
      'Pranav',
      deps
    );
    expect(followUpRes.phase).toBe('NEXT_QUESTION');
    expect(followUpRes.currentQuestion?.id).toBe('q_2');
    expect(followUpRes.currentQuestion?.isFollowUp).toBe(false);

    // 7. Answer to q_2 completes interview and generates report
    const finalRes = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'We rolled back the bad deploy and added canary alerts.', turnId: 't7' },
      'Pranav',
      deps
    );
    expect(finalRes.phase).toBe('COMPLETED');
    expect(finalRes.progress.isComplete).toBe(true);
    expect(finalRes.reportPending).toBe(false);
    expect(deps.generateReport).toHaveBeenCalledTimes(1);
  });

  it('prevents duplicate answers and duplicate question advancement on replayed turnId', async () => {
    await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't1' }, 'Pranav', deps);
    await processConversationalTurn('session_1', 'user_owner', { action: 'USER_RESPONSE', transcript: 'Yes ready', turnId: 't2' }, 'Pranav', deps);
    const first = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'My intro background.', turnId: 't3' },
      'Pranav',
      deps
    );
    const replay = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'My intro background.', turnId: 't3' },
      'Pranav',
      deps
    );

    expect(replay.idempotentReplay).toBe(true);
    expect(replay.currentQuestion?.id).toBe(first.currentQuestion?.id);
    expect(answersStore.filter((a) => a.questionId === 'q_self_intro')).toHaveLength(1);
  });

  it('prevents duplicate follow-up questions that match already-asked questions', async () => {
    await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't1' }, 'Pranav', deps);
    await processConversationalTurn('session_1', 'user_owner', { action: 'USER_RESPONSE', transcript: 'Yes', turnId: 't2' }, 'Pranav', deps);
    await processConversationalTurn('session_1', 'user_owner', { action: 'USER_RESPONSE', transcript: 'Intro.', turnId: 't3' }, 'Pranav', deps);

    // Return a follow-up that duplicates q_1
    (deps.processAdaptive as any).mockResolvedValueOnce({
      followUp: {
        shouldGenerate: true,
        question: 'How do you design an idempotent payment API?',
      },
    });

    const res = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: 'We use idempotency keys.', turnId: 't4' },
      'Pranav',
      deps
    );
    expect(res.phase).toBe('NEXT_QUESTION');
    expect(res.currentQuestion?.id).toBe('q_2');
  });

  it('handles silence gracefully without advancing or saving empty answers', async () => {
    await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't1' }, 'Pranav', deps);
    await processConversationalTurn('session_1', 'user_owner', { action: 'USER_RESPONSE', transcript: 'Ready', turnId: 't2' }, 'Pranav', deps);
    await processConversationalTurn('session_1', 'user_owner', { action: 'USER_RESPONSE', transcript: 'Intro', turnId: 't3' }, 'Pranav', deps);

    const silenceRes = await processConversationalTurn(
      'session_1',
      'user_owner',
      { action: 'USER_RESPONSE', transcript: '   ', turnId: 't4' },
      'Pranav',
      deps
    );

    expect(silenceRes.phase).toBe('NEXT_QUESTION');
    expect(silenceRes.currentQuestion?.id).toBe('q_1');
    expect(answersStore.filter((a) => a.questionId === 'q_1')).toHaveLength(0);
  });

  it('handles TTS failure and report generation failure gracefully', async () => {
    (deps.synthesizeSpeech as any).mockRejectedValue(new Error('ElevenLabs 429'));
    (deps.generateReport as any).mockRejectedValue(new Error('Groq quota exceeded'));

    const initRes = await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't1' }, 'Pranav', deps);
    expect(initRes.ttsAvailable).toBe(false);
    expect(initRes.audioBase64).toBeNull();
    expect(initRes.phase).toBe('WAITING_FOR_READY');

    const endRes = await processConversationalTurn('session_1', 'user_owner', { action: 'END', turnId: 't2' }, 'Pranav', deps);
    expect(endRes.phase).toBe('COMPLETED');
    expect(endRes.reportPending).toBe(true);
  });

  it('supports REPEAT, PAUSE, RESUME, and INIT session recovery', async () => {
    await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't1' }, 'Pranav', deps);
    await processConversationalTurn('session_1', 'user_owner', { action: 'USER_RESPONSE', transcript: 'Yes', turnId: 't2' }, 'Pranav', deps);

    const repeatRes = await processConversationalTurn('session_1', 'user_owner', { action: 'REPEAT' }, 'Pranav', deps);
    expect(repeatRes.phase).toBe('SELF_INTRO');
    expect(repeatRes.aiText).toContain('introduce yourself');

    const pauseRes = await processConversationalTurn('session_1', 'user_owner', { action: 'PAUSE', turnId: 't3' }, 'Pranav', deps);
    expect(pauseRes.phase).toBe('PAUSED');

    const resumeRes = await processConversationalTurn('session_1', 'user_owner', { action: 'RESUME', turnId: 't4' }, 'Pranav', deps);
    expect(resumeRes.phase).toBe('SELF_INTRO');

    const recoverRes = await processConversationalTurn('session_1', 'user_owner', { action: 'INIT', turnId: 't5' }, 'Pranav', deps);
    expect(recoverRes.idempotentReplay).toBe(true);
    expect(recoverRes.phase).toBe('SELF_INTRO');
  });
});

