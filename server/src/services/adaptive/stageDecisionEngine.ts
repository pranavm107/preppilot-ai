import { aiGateway } from '../ai/aiGateway';
import type { InterviewStageId } from '../../types/interview';
import type { ConversationTurnEntry } from '../../types/conversationalInterview';

export type AdaptiveTurnDecisionType =
  | 'CLARIFICATION'
  | 'TECHNICAL_FOLLOW_UP'
  | 'DEEPER_EXPLORATION'
  | 'NEW_QUESTION'
  | 'STAGE_TRANSITION';

export interface StageDecisionInput {
  userId?: string;
  targetRole: string;
  targetCompany: string;
  experienceLevel: string;
  jobDescription?: string | null;
  resumeSummary?: string | null;
  currentStageId: InterviewStageId;
  nextStageId?: InterviewStageId | null;
  shouldTransitionStage: boolean;
  remainingTimeMs: number;
  currentQuestionText: string;
  candidateAnswer: string;
  followUpCountForCurrentQuestion: number;
  maxFollowUpsPerQuestion: number;
  recentHistory: ConversationTurnEntry[];
  seedQuestionFallback?: string | null;
  askedTexts: string[];
}

export interface StageDecisionOutput {
  action: AdaptiveTurnDecisionType;
  spokenResponse: string;
  questionOnly: string;
  evidenceSufficient: boolean;
  usedFallback: boolean;
}

function normalizeForDup(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

export function isDuplicatePrompt(candidate: string, askedTexts: string[]): boolean {
  const norm = normalizeForDup(candidate);
  if (!norm) return true;
  return askedTexts.some((prev) => {
    const p = normalizeForDup(prev);
    return p === norm || (norm.length > 20 && p.includes(norm));
  });
}

const STAGE_FALLBACK_QUESTIONS: Record<InterviewStageId, (role: string) => string> = {
  WELCOME_INTRO: (role) =>
    `Could you briefly walk me through your background and what interests you about this ${role} role?`,
  RESUME_DEEP_DIVE: () =>
    `Could you walk me through a recent project from your experience, specifically your individual contribution and key technical decisions?`,
  ROLE_TECHNICAL: (role) =>
    `What core technical concepts or architecture patterns are most critical in your day-to-day work as a ${role}?`,
  PRACTICAL_PROBLEM_SOLVING: () =>
    `Imagine a production service you own suddenly sees a 5x latency spike. How would you systematically diagnose and mitigate it?`,
  BEHAVIORAL: () =>
    `Tell me about a time you navigated a disagreement or ambiguous requirement on a team. What did you do and what was the outcome?`,
  CANDIDATE_QA_OUTRO: (role) =>
    `We are nearing the end of our time. Do you have any questions for me about the ${role} role or team?`,
};

export async function decideNextStageTurn(
  input: StageDecisionInput
): Promise<StageDecisionOutput> {
  const targetStage = input.shouldTransitionStage && input.nextStageId
    ? input.nextStageId
    : input.currentStageId;

  const canFollowUp =
    !input.shouldTransitionStage &&
    input.followUpCountForCurrentQuestion < input.maxFollowUpsPerQuestion;

  const remainingMinutes = Math.max(1, Math.round(input.remainingTimeMs / 60_000));
  const recentTurnsText = input.recentHistory
    .slice(-6)
    .map((h) => `${h.role === 'ai' ? 'Interviewer' : 'Candidate'}: ${h.text}`)
    .join('\n');

  const prompt = `You are a professional human-like AI interviewer conducting a live voice interview.
Role: ${input.targetRole} at ${input.targetCompany || 'the company'} (${input.experienceLevel} level)
Current Stage: ${input.currentStageId}
Target Stage for this turn: ${targetStage}
Must Transition Stage Now: ${input.shouldTransitionStage ? 'YES' : 'NO'}
Remaining Interview Time: ~${remainingMinutes} minute(s)
Follow-ups used on current topic: ${input.followUpCountForCurrentQuestion}/${input.maxFollowUpsPerQuestion}
Can ask follow-up/clarification: ${canFollowUp ? 'YES' : 'NO'}

${input.resumeSummary ? `Verified Candidate Resume Summary:\n${input.resumeSummary}\n` : 'No resume provided.'}
${input.jobDescription ? `Job Description:\n${input.jobDescription.slice(0, 1200)}\n` : ''}
Recent Conversation:
${recentTurnsText || 'None'}

Latest Question: "${input.currentQuestionText}"
Candidate Answer: "${input.candidateAnswer}"

STRICT RULES:
1. NEVER invent resume projects, metrics, or private company details not present above.
2. NEVER repeat a question already asked in Recent Conversation.
3. Keep spokenResponse concise (2-3 natural sentences max), warm, and conversational.
4. If Must Transition Stage Now is YES, acknowledge the candidate's answer briefly and bridge naturally into Target Stage (${targetStage}).
5. Choose action from: "CLARIFICATION", "TECHNICAL_FOLLOW_UP", "DEEPER_EXPLORATION", "NEW_QUESTION", "STAGE_TRANSITION".
   If Can ask follow-up/clarification is NO, only use "NEW_QUESTION" or "STAGE_TRANSITION".

Return valid JSON only:
{
  "action": "CLARIFICATION" | "TECHNICAL_FOLLOW_UP" | "DEEPER_EXPLORATION" | "NEW_QUESTION" | "STAGE_TRANSITION",
  "spokenResponse": "Natural acknowledgement + next prompt or transition",
  "questionOnly": "Just the core question being asked",
  "evidenceSufficient": boolean
}`;

  try {
    const res = await aiGateway.executeStructured<{
      action: AdaptiveTurnDecisionType;
      spokenResponse: string;
      questionOnly: string;
      evidenceSufficient: boolean;
    }>({
      task: 'CONVERSATIONAL_ADAPTIVE_TURN',
      userId: input.userId || null,
      prompt,
      validator: (data: any) => {
        if (!data || typeof data.spokenResponse !== 'string' || !data.spokenResponse.trim()) {
          throw new Error('Missing spokenResponse');
        }
        return data as {
          action: AdaptiveTurnDecisionType;
          spokenResponse: string;
          questionOnly: string;
          evidenceSufficient: boolean;
        };
      },
    });

    const parsed = res.data;
    const candidateQ = (parsed.questionOnly || parsed.spokenResponse).trim();

    if (!isDuplicatePrompt(candidateQ, input.askedTexts)) {
      let action = parsed.action;
      if (input.shouldTransitionStage) {
        action = 'STAGE_TRANSITION';
      } else if (!canFollowUp && (action === 'CLARIFICATION' || action === 'TECHNICAL_FOLLOW_UP' || action === 'DEEPER_EXPLORATION')) {
        action = 'NEW_QUESTION';
      }
      return {
        action,
        spokenResponse: parsed.spokenResponse.trim(),
        questionOnly: candidateQ,
        evidenceSufficient: Boolean(parsed.evidenceSufficient),
        usedFallback: false,
      };
    }
  } catch {
    // Fall through to deterministic fallback below
  }

  // Deterministic, non-duplicate fallback
  const fallbackQ =
    input.seedQuestionFallback && !isDuplicatePrompt(input.seedQuestionFallback, input.askedTexts)
      ? input.seedQuestionFallback
      : STAGE_FALLBACK_QUESTIONS[targetStage](input.targetRole);

  const prefix = input.shouldTransitionStage
    ? `Thank you for sharing that. Let's move into the next part of our conversation. `
    : `Thank you. `;

  return {
    action: input.shouldTransitionStage ? 'STAGE_TRANSITION' : 'NEW_QUESTION',
    spokenResponse: `${prefix}${fallbackQ}`,
    questionOnly: fallbackQ,
    evidenceSufficient: true,
    usedFallback: true,
  };
}
