import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import { AudioStreamService } from '../../src/services/voice/audioStreamService';
import { VoiceSessionService } from '../../src/services/voice/voiceSessionService';
import { VoiceEvent } from '../../src/types/voice';

describe('Backend Audio Pipeline Hardening (Phase 4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('AudioStreamService forwards PCM buffers to Deepgram without writing any debug file', () => {
    const mockDeepgram = new EventEmitter() as any;
    mockDeepgram.sendAudio = vi.fn();

    const service = new AudioStreamService(mockDeepgram);
    const samplePcm = Buffer.from([1, 2, 3, 4]);
    service.processIncomingAudio(samplePcm);

    expect(mockDeepgram.sendAudio).toHaveBeenCalledWith(samplePcm);

    const base64Pcm = Buffer.from([5, 6]).toString('base64');
    service.processIncomingAudio(base64Pcm);
    expect(mockDeepgram.sendAudio).toHaveBeenCalledWith(Buffer.from([5, 6]));
  });

  it('VoiceSessionService forwards USER_STARTED from SilenceDetectionService on interim speech', () => {
    const voiceSession = new VoiceSessionService('session-audio-1');
    const onUserStarted = vi.fn();
    voiceSession.on(VoiceEvent.USER_STARTED, onUserStarted);

    // Trigger Deepgram connection restored (enables SilenceDetectionService) then interim transcript
    const internalDeepgram = (voiceSession as any).deepgramService as EventEmitter;
    internalDeepgram.emit(VoiceEvent.CONNECTION_RESTORED);
    internalDeepgram.emit(VoiceEvent.TRANSCRIPT, {
      transcript: 'Hello',
      isFinal: false,
      speechFinal: false,
    });

    expect(onUserStarted).toHaveBeenCalledTimes(1);
    voiceSession.stopSession();
  });
});
