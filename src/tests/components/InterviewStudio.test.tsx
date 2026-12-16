// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { InterviewStudioHeader } from '../../components/voice/InterviewStudioHeader';
import { InterviewerVideoPanel } from '../../components/voice/InterviewerVideoPanel';
import { CandidateVideoPanel } from '../../components/voice/CandidateVideoPanel';
import { LiveCaptionsPanel } from '../../components/voice/LiveCaptionsPanel';

describe('Interview Studio UI Components (Phase 3)', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders InterviewStudioHeader with branding, duration, stage, connection status, timer, and exit button', () => {
    const onExit = vi.fn();
    render(
      <InterviewStudioHeader
        interviewTitle="Technical Interview"
        role="Senior Backend Engineer"
        company="Acme"
        durationMinutes={30}
        stageLabel="Stage 2 of 6 · Resume Deep Dive"
        connectionStatus="connected"
        elapsedLabel="04:15"
        onExitClick={onExit}
      />
    );

    expect(screen.getByText('PrepPilot AI')).toBeInTheDocument();
    expect(screen.getByText('30 min')).toBeInTheDocument();
    expect(screen.getByTestId('studio-stage-indicator')).toHaveTextContent(
      'Stage 2 of 6 · Resume Deep Dive'
    );
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('04:15')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Exit Interview/i }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it.each([
    { audioState: 'PREPARING' as const, phase: 'WAITING_FOR_READY' as const, isSpeaking: false, isListening: false, expectedState: 'idle', expectedLabel: 'Ready' },
    { audioState: 'LISTENING' as const, phase: 'LISTENING' as const, isSpeaking: false, isListening: true, expectedState: 'listening', expectedLabel: 'Listening to you...' },
    { audioState: 'PROCESSING' as const, phase: 'PROCESSING' as const, isSpeaking: false, isListening: false, expectedState: 'processing', expectedLabel: 'Thinking...' },
    { audioState: 'AI_SPEAKING' as const, phase: 'AI_SPEAKING' as const, isSpeaking: true, isListening: false, expectedState: 'speaking', expectedLabel: 'AI Interviewer Speaking' },
    { audioState: 'PAUSED' as const, phase: 'PAUSED' as const, isSpeaking: false, isListening: false, expectedState: 'paused', expectedLabel: 'Interview Paused' },
    { audioState: 'ERROR' as const, phase: 'ERROR' as const, isSpeaking: false, isListening: false, expectedState: 'error', expectedLabel: 'Connection Issue' },
  ])(
    'renders InterviewerVideoPanel in $expectedState state',
    ({ audioState, phase, isSpeaking, isListening, expectedState, expectedLabel }) => {
      render(
        <InterviewerVideoPanel
          audioState={audioState}
          conversationalPhase={phase}
          isSpeaking={isSpeaking}
          isListening={isListening}
          isMuted={false}
          aiText="Tell me about a system you scaled."
          currentQuestion={{
            id: 'q-1',
            question: 'Tell me about a system you scaled.',
            isFollowUp: true,
            index: 0,
            total: 5,
          }}
        />
      );

      const stage = screen.getByLabelText('AI Interviewer Stage');
      expect(stage).toHaveAttribute('data-orb-state', expectedState);
      expect(screen.getByText(expectedLabel)).toBeInTheDocument();
      expect(screen.getByText('Follow-up Question')).toBeInTheDocument();
      expect(screen.getByAltText(/Professional interviewer seated in a bright modern office/i)).toHaveAttribute(
        'src',
        '/images/interviewer-portrait.jpg'
      );
      expect(screen.getByTestId('interviewer-subtitle')).toHaveTextContent('Tell me about a system you scaled.');
    }
  );

  it('renders CandidateVideoPanel placeholders (off and permission_denied) and resize toggle', () => {
    const { rerender } = render(
      <CandidateVideoPanel cameraState="off" candidateName="Alex" isMicMuted={false} />
    );
    expect(screen.getByText('Camera Off')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Expand candidate video/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Expand candidate video/i }));
    expect(screen.getByRole('button', { name: /Shrink candidate video/i })).toBeInTheDocument();

    rerender(
      <CandidateVideoPanel cameraState="permission_denied" candidateName="Alex" isMicMuted={true} />
    );
    expect(screen.getByText('Camera access denied')).toBeInTheDocument();
    expect(screen.getByText('Alex · Muted')).toBeInTheDocument();
  });

  it('renders LiveCaptionsPanel with speaker-attributed history and expand/collapse', () => {
    const onToggle = vi.fn();
    render(
      <LiveCaptionsPanel
        liveTranscript="We used Redis for caching."
        isListening={true}
        history={[
          {
            turnId: 't-1',
            role: 'ai',
            phase: 'NEXT_QUESTION',
            text: 'How did you handle cache invalidation?',
            timestamp: '2026-12-14T17:00:00Z',
          },
          {
            turnId: 't-2',
            role: 'candidate',
            phase: 'LISTENING',
            text: 'We used write-through with TTL.',
            timestamp: '2026-12-14T17:00:30Z',
          },
        ]}
        isHistoryOpen={true}
        onToggleHistory={onToggle}
      />
    );

    expect(screen.getByText('We used Redis for caching.')).toBeInTheDocument();
    expect(screen.getByText('PrepPilot AI')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('How did you handle cache invalidation?')).toBeInTheDocument();
    expect(screen.getByText('We used write-through with TTL.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Collapse transcript history/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
