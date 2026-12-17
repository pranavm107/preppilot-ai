import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { API_BASE_URL } from '../config/api';
import {
  type MicPermissionState,
  type VoiceErrorDetails,
  isVoiceSecureContext,
  queryMicrophonePermission,
  classifyGetUserMediaError,
  getVoiceErrorDetailsForState,
} from '../utils/voicePermissions';
import type { InterviewStageState, SessionTimingState } from '../types/interview';

export type { MicPermissionState, VoiceErrorDetails };

export type InterviewState =
  | 'READY'
  | 'LISTENING'
  | 'PAUSED'
  | 'SUBMITTING'
  | 'SCORING'
  | 'SHOW_FEEDBACK'
  | 'NEXT_QUESTION'
  | 'GENERATING_REPORT'
  | 'REPORT_READY'
  | 'REPORT_PENDING'
  | 'COMPLETED';

export type AudioState =
  | 'PREPARING'
  | 'AI_SPEAKING'
  | 'LISTENING'
  | 'PROCESSING'
  | 'PAUSED'
  | 'ERROR';

export interface ConversationalQuestionInfo {
  id: string;
  question: string;
  isFollowUp: boolean;
  index: number;
  total: number;
}

export interface ConversationalTurnResult {
  sessionId: string;
  phase: string;
  aiText: string;
  audioBase64: string | null;
  ttsAvailable: boolean;
  currentQuestion: ConversationalQuestionInfo | null;
  progress: {
    questionsAsked: number;
    totalQuestions: number;
    isComplete: boolean;
  };
  reportPending: boolean;
  idempotentReplay: boolean;
  timing?: SessionTimingState;
  stageState?: InterviewStageState;
}

export interface VoiceState {
  isSpeaking: boolean;
  isListening: boolean;
  audioLevel: number;
  audioState: AudioState;
  interviewState: InterviewState;
  conversationalPhase: string | null;
  currentAiText: string;
  currentQuestion: ConversationalQuestionInfo | null;
  progress: {
    questionsAsked: number;
    totalQuestions: number;
    isComplete: boolean;
  } | null;
  timing: SessionTimingState | null;
  stageState: InterviewStageState | null;
  timeWarning: { remainingMs: number; message: string } | null;
  reportPending: boolean;
  transcript: string;
  isMuted: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  permissionState: MicPermissionState;
  micPermissionDenied: boolean;
  voiceError: string | null;
  errorDetails: VoiceErrorDetails | null;
}

export interface VoiceInterviewOptions {
  autoTurnProcessing?: boolean;
  silenceDebounceMs?: number;
  bargeInRmsThreshold?: number;
  candidateName?: string;
  onFinishAnswer?: (transcript: string) => void;
  onNextQuestion?: () => void;
  onTurnComplete?: (result: ConversationalTurnResult) => void;
  onSessionCompleted?: (result: ConversationalTurnResult) => void;
}

const DEFAULT_SILENCE_DEBOUNCE_MS = 1200;
const DEFAULT_BARGE_IN_RMS_THRESHOLD = 0.06;
const BARGE_IN_CONSECUTIVE_FRAMES = 3;
const TARGET_DEEPGRAM_SAMPLE_RATE = 16000;

/**
 * Resamples Float32 audio from the browser's actual AudioContext sampleRate
 * to Deepgram's expected 16kHz linear16 PCM format using linear interpolation.
 */
export function resampleFloat32ToInt16Pcm(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = TARGET_DEEPGRAM_SAMPLE_RATE
): Int16Array {
  if (!inputSampleRate || inputSampleRate === targetSampleRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const idx0 = Math.floor(srcIndex);
    const idx1 = Math.min(idx0 + 1, input.length - 1);
    const frac = srcIndex - idx0;
    const sample = input[idx0] + (input[idx1] - input[idx0]) * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

export function useVoiceInterview(sessionId: string | undefined, options?: VoiceInterviewOptions) {
  const { getToken } = useAuth();
  const optionsRef = useRef(options);
  const getTokenRef = useRef(getToken);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const [state, setState] = useState<VoiceState>({
    isSpeaking: false,
    isListening: false,
    audioLevel: 0,
    audioState: 'PREPARING',
    interviewState: 'READY',
    conversationalPhase: null,
    currentAiText: '',
    currentQuestion: null,
    progress: null,
    timing: null,
    stageState: null,
    timeWarning: null,
    reportPending: false,
    transcript: '',
    isMuted: false,
    connectionStatus: 'disconnected',
    permissionState: 'IDLE',
    micPermissionDenied: false,
    voiceError: null,
    errorDetails: null,
  });

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const playbackAudioContextRef = useRef<AudioContext | null>(null);
  const mediaElementSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const playbackGenerationRef = useRef(0);
  const lastAudioLevelEmitRef = useRef(0);
  const lastAudioLevelValueRef = useRef(0);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnStartTimeRef = useRef<string | null>(null);
  const isStartingRef = useRef(false);
  const isProcessingTurnRef = useRef(false);
  const isCompletedRef = useRef(false);
  const isMountedRef = useRef(true);
  const bargeInFramesRef = useRef(0);
  const lastSubmittedTurnKeyRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stopAnalyserLoop = useCallback(() => {
    if (analyserRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (mediaElementSourceRef.current) {
      try {
        mediaElementSourceRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      mediaElementSourceRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      analyserRef.current = null;
    }
    lastAudioLevelValueRef.current = 0;
  }, []);

  const stopCurrentAudio = useCallback(() => {
    playbackGenerationRef.current += 1;
    stopAnalyserLoop();
    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.onended = null;
        currentAudioRef.current.onerror = null;
        currentAudioRef.current.pause();
        currentAudioRef.current.currentTime = 0;
      } catch {
        // Ignore audio stop errors
      }
      currentAudioRef.current = null;
    }
    setState((prev) => (prev.audioLevel !== 0 ? { ...prev, audioLevel: 0 } : prev));
  }, [stopAnalyserLoop]);

  // Sync microphone track enabled state with isMuted only (keep open for barge-in)
  useEffect(() => {
    if (streamRef.current) {
      const audioTrack = streamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !state.isMuted;
      }
    }
  }, [state.isMuted]);

  const cleanupAudioResources = useCallback(() => {
    clearSilenceTimer();
    stopCurrentAudio();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors during cleanup
      }
      processorRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (playbackAudioContextRef.current) {
      playbackAudioContextRef.current.close().catch(() => {});
      playbackAudioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.onended = null;
          track.stop();
        } catch {
          // Ignore track stop errors during cleanup
        }
      });
      streamRef.current = null;
    }
  }, [clearSilenceTimer, stopCurrentAudio]);

  const disconnectWebSocket = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setState((prev) => ({ ...prev, connectionStatus: 'disconnected' }));
  }, []);

  const interruptAiSpeech = useCallback(() => {
    if (!stateRef.current.isSpeaking && !currentAudioRef.current) return;
    stopCurrentAudio();
    clearSilenceTimer();
    bargeInFramesRef.current = 0;
    turnStartTimeRef.current = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      isSpeaking: false,
      isListening: !prev.isMuted,
      audioState: prev.isMuted ? 'PAUSED' : 'LISTENING',
      interviewState: prev.isMuted ? 'PAUSED' : 'LISTENING',
      transcript: '',
    }));
  }, [stopCurrentAudio, clearSilenceTimer]);

  const playAudioBase64 = useCallback(
    (audioBase64: string, onComplete?: () => void) => {
      stopCurrentAudio();
      const generation = playbackGenerationRef.current;
      const audio = new Audio(`data:audio/mpeg;base64,${audioBase64}`);
      currentAudioRef.current = audio;

      setState((prev) => ({
        ...prev,
        isSpeaking: true,
        isListening: false,
        audioLevel: 0,
        audioState: 'AI_SPEAKING',
      }));

      // Attach Web Audio AnalyserNode for real-time orb reactivity when supported
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          let ctx = playbackAudioContextRef.current;
          if (!ctx || ctx.state === 'closed') {
            ctx = new AudioCtx();
            playbackAudioContextRef.current = ctx;
          }
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().catch(() => {});
          }
          if (typeof ctx.createMediaElementSource === 'function' && typeof ctx.createAnalyser === 'function') {
            const source = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.75;
            source.connect(analyser);
            analyser.connect(ctx.destination);
            mediaElementSourceRef.current = source;
            analyserRef.current = analyser;

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const sampleLevel = (now: number) => {
              if (
                playbackGenerationRef.current !== generation ||
                currentAudioRef.current !== audio ||
                !analyserRef.current ||
                !isMountedRef.current
              ) {
                return;
              }
              if (now - lastAudioLevelEmitRef.current >= 40) {
                analyserRef.current.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) {
                  sum += dataArray[i];
                }
                const normalized = Math.min(1, sum / (Math.max(1, dataArray.length) * 160));
                if (Math.abs(normalized - lastAudioLevelValueRef.current) >= 0.03) {
                  lastAudioLevelValueRef.current = normalized;
                  lastAudioLevelEmitRef.current = now;
                  setState((prev) => ({ ...prev, audioLevel: normalized }));
                }
              }
              if (typeof requestAnimationFrame === 'function') {
                analyserRafRef.current = requestAnimationFrame(sampleLevel);
              }
            };
            if (typeof requestAnimationFrame === 'function') {
              analyserRafRef.current = requestAnimationFrame(sampleLevel);
            }
          }
        }
      } catch {
        // Fallback cleanly to standard HTMLAudioElement playback if AnalyserNode setup fails
      }

      const handleFinish = () => {
        if (playbackGenerationRef.current !== generation || currentAudioRef.current !== audio) return;
        stopAnalyserLoop();
        currentAudioRef.current = null;
        if (!isMountedRef.current) return;
        if (isCompletedRef.current) {
          setState((prev) => ({
            ...prev,
            isSpeaking: false,
            isListening: false,
            audioLevel: 0,
            interviewState: 'COMPLETED',
          }));
          onComplete?.();
          return;
        }
        turnStartTimeRef.current = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          isSpeaking: false,
          isListening: !prev.isMuted,
          audioLevel: 0,
          audioState: prev.isMuted ? 'PAUSED' : 'LISTENING',
          interviewState: prev.isMuted ? 'PAUSED' : 'LISTENING',
        }));
        onComplete?.();
      };

      audio.onended = handleFinish;
      audio.onerror = handleFinish;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          handleFinish();
        });
      }
    },
    [stopCurrentAudio, stopAnalyserLoop]
  );

  const submitConversationalTurn = useCallback(
    async (
      action: 'INIT' | 'USER_RESPONSE' | 'REPEAT' | 'PAUSE' | 'RESUME' | 'END',
      transcriptOverride?: string
    ): Promise<ConversationalTurnResult | null> => {
      if (!sessionId) return null;
      if (action === 'USER_RESPONSE' && isProcessingTurnRef.current) {
        return null;
      }

      const rawTranscript = (transcriptOverride ?? stateRef.current.transcript).trim();
      if (action === 'USER_RESPONSE') {
        const dedupeKey = `${stateRef.current.conversationalPhase || ''}:${rawTranscript}`;
        if (rawTranscript && lastSubmittedTurnKeyRef.current === dedupeKey && isProcessingTurnRef.current) {
          return null;
        }
        lastSubmittedTurnKeyRef.current = dedupeKey;
        isProcessingTurnRef.current = true;
      }

      clearSilenceTimer();
      setState((prev) => ({
        ...prev,
        audioState: action === 'PAUSE' ? 'PAUSED' : 'PROCESSING',
        interviewState: action === 'PAUSE' ? 'PAUSED' : 'SUBMITTING',
        isListening: false,
      }));

      const turnId = `turn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      try {
        const token = await getTokenRef.current();
        const response = await fetch(`${API_BASE_URL}/api/interview-sessions/${sessionId}/voice-turn`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            action,
            transcript: action === 'USER_RESPONSE' ? rawTranscript : undefined,
            turnId,
            answerStartTime: turnStartTimeRef.current || undefined,
            wordCount: rawTranscript ? rawTranscript.split(/\s+/).filter(Boolean).length : 0,
            candidateName: optionsRef.current?.candidateName,
          }),
        });

        if (!response.ok) {
          throw new Error(`Turn request failed (${response.status})`);
        }

        const result = (await response.json()) as ConversationalTurnResult;
        if (!isMountedRef.current) return result;

        const isComplete = result.phase === 'COMPLETED' || result.progress?.isComplete;
        if (isComplete) {
          isCompletedRef.current = true;
        }

        setState((prev) => ({
          ...prev,
          conversationalPhase: result.phase,
          currentAiText: result.aiText,
          currentQuestion: result.currentQuestion,
          progress: result.progress,
          ...(result.timing ? { timing: result.timing } : {}),
          ...(result.stageState ? { stageState: result.stageState } : {}),
          reportPending: result.reportPending,
          transcript: action === 'USER_RESPONSE' ? '' : prev.transcript,
          interviewState: isComplete ? 'COMPLETED' : action === 'PAUSE' ? 'PAUSED' : prev.interviewState,
        }));

        optionsRef.current?.onTurnComplete?.(result);

        if (result.audioBase64 && action !== 'PAUSE') {
          playAudioBase64(result.audioBase64, () => {
            if (isComplete) {
              cleanupAudioResources();
              disconnectWebSocket();
              optionsRef.current?.onSessionCompleted?.(result);
            }
          });
        } else if (isComplete) {
          cleanupAudioResources();
          disconnectWebSocket();
          optionsRef.current?.onSessionCompleted?.(result);
        } else if (action !== 'PAUSE') {
          turnStartTimeRef.current = new Date().toISOString();
          setState((prev) => ({
            ...prev,
            isSpeaking: false,
            isListening: !prev.isMuted,
            audioState: prev.isMuted ? 'PAUSED' : 'LISTENING',
            interviewState: prev.isMuted ? 'PAUSED' : 'LISTENING',
          }));
        }

        return result;
      } catch (err) {
        if (isMountedRef.current) {
          setState((prev) => ({
            ...prev,
            audioState: 'ERROR',
            voiceError: err instanceof Error ? err.message : 'Failed to process conversation turn',
          }));
        }
        return null;
      } finally {
        if (action === 'USER_RESPONSE') {
          isProcessingTurnRef.current = false;
        }
      }
    },
    [sessionId, clearSilenceTimer, playAudioBase64, cleanupAudioResources, disconnectWebSocket]
  );

  const scheduleTurnCompletion = useCallback(
    (delayMs?: number) => {
      if (isCompletedRef.current || isProcessingTurnRef.current || stateRef.current.isSpeaking || stateRef.current.isMuted) {
        return;
      }
      if (!stateRef.current.transcript.trim()) {
        return;
      }

      clearSilenceTimer();
      const timeout = delayMs ?? optionsRef.current?.silenceDebounceMs ?? DEFAULT_SILENCE_DEBOUNCE_MS;
      silenceTimerRef.current = setTimeout(() => {
        const finalTranscript = stateRef.current.transcript.trim();
        if (!finalTranscript || isProcessingTurnRef.current || stateRef.current.isSpeaking || isCompletedRef.current) {
          return;
        }

        if (optionsRef.current?.autoTurnProcessing) {
          void submitConversationalTurn('USER_RESPONSE', finalTranscript);
        } else if (optionsRef.current?.onFinishAnswer) {
          setState((prev) => ({ ...prev, audioState: 'PROCESSING', interviewState: 'SUBMITTING', isListening: false }));
          optionsRef.current.onFinishAnswer(finalTranscript);
        }
      }, timeout);
    },
    [clearSilenceTimer, submitConversationalTurn]
  );

  const startVoice = useCallback(async () => {
    if (!sessionId || isStartingRef.current || isCompletedRef.current) return;
    isStartingRef.current = true;

    try {
      if (wsRef.current) disconnectWebSocket();
      cleanupAudioResources();
      setState((prev) => ({ ...prev, audioState: 'PREPARING' }));

      // 1. Secure context check
      if (!isVoiceSecureContext()) {
        const details = getVoiceErrorDetailsForState('SECURE_CONTEXT_REQUIRED')!;
        setState((prev) => ({
          ...prev,
          connectionStatus: 'disconnected',
          audioState: 'ERROR',
          permissionState: 'SECURE_CONTEXT_REQUIRED',
          micPermissionDenied: false,
          voiceError: details.message,
          errorDetails: details,
        }));
        return;
      }

      // 2. MediaDevices API availability check
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        const details = classifyGetUserMediaError(new Error('MediaDevices unavailable'));
        setState((prev) => ({
          ...prev,
          connectionStatus: 'disconnected',
          audioState: 'ERROR',
          permissionState: details.state,
          micPermissionDenied: false,
          voiceError: details.message,
          errorDetails: details,
        }));
        return;
      }

      // 3. Query Permissions API
      const queriedPerm = await queryMicrophonePermission();

      // 4. Request microphone permission with echo cancellation, noise suppression, AGC
      setState((prev) => ({
        ...prev,
        permissionState: 'REQUESTING_PERMISSION',
        micPermissionDenied: false,
        voiceError: null,
        errorDetails: null,
      }));

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (micErr: unknown) {
        if (import.meta.env.DEV) {
          console.error('Microphone access error:', micErr);
        }
        const postQueryPerm = queriedPerm === 'unsupported' ? await queryMicrophonePermission() : queriedPerm;
        const details = classifyGetUserMediaError(micErr, postQueryPerm);
        const isDenied = details.state === 'PERMISSION_DENIED' || details.state === 'PERMISSION_BLOCKED';
        setState((prev) => ({
          ...prev,
          connectionStatus: 'disconnected',
          audioState: 'ERROR',
          permissionState: details.state,
          micPermissionDenied: isDenied,
          voiceError: details.message,
          errorDetails: details,
        }));
        return;
      }

      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      // Handle unexpected microphone hardware disconnection
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (!isMountedRef.current || isCompletedRef.current) return;
          const details = getVoiceErrorDetailsForState('MICROPHONE_UNAVAILABLE')!;
          setState((prev) => ({
            ...prev,
            isListening: false,
            audioState: 'ERROR',
            permissionState: 'MICROPHONE_UNAVAILABLE',
            voiceError: details.message,
            errorDetails: details,
          }));
        };
      }

      streamRef.current = stream;
      setState((prev) => ({
        ...prev,
        permissionState: 'PERMISSION_GRANTED',
        micPermissionDenied: false,
      }));

      // 5. Initialize AudioContext & audio processing
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioContext = new AudioCtx({ sampleRate: TARGET_DEEPGRAM_SAMPLE_RATE });
        if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
          await audioContext.resume().catch(() => {});
        }
        audioContextRef.current = audioContext;
        const actualSampleRate = audioContext.sampleRate || TARGET_DEEPGRAM_SAMPLE_RATE;

        if (import.meta.env.DEV) {
          console.debug('[VoiceAudio] initialized AudioContext', {
            requestedSampleRate: TARGET_DEEPGRAM_SAMPLE_RATE,
            actualSampleRate,
          });
        }

        const source = audioContext.createMediaStreamSource(stream);
        const processor = audioContext.createScriptProcessor(4096, 1, 1);

        processor.onaudioprocess = (e) => {
          const currentState = stateRef.current;
          if (isCompletedRef.current || currentState.isMuted) return;

          const float32Array = e.inputBuffer.getChannelData(0);

          // Barge-in RMS energy detection while AI is speaking
          if (currentState.isSpeaking) {
            let sumSq = 0;
            for (let i = 0; i < float32Array.length; i++) {
              sumSq += float32Array[i] * float32Array[i];
            }
            const rms = Math.sqrt(sumSq / Math.max(1, float32Array.length));
            const threshold = optionsRef.current?.bargeInRmsThreshold ?? DEFAULT_BARGE_IN_RMS_THRESHOLD;
            if (rms >= threshold) {
              bargeInFramesRef.current += 1;
              if (bargeInFramesRef.current >= BARGE_IN_CONSECUTIVE_FRAMES) {
                interruptAiSpeech();
              }
            } else {
              bargeInFramesRef.current = 0;
            }
            // Do not stream mic audio to Deepgram while AI TTS is actively playing
            return;
          }

          if (wsRef.current?.readyState === WebSocket.OPEN) {
            const int16Array = resampleFloat32ToInt16Pcm(
              float32Array,
              actualSampleRate,
              TARGET_DEEPGRAM_SAMPLE_RATE
            );
            wsRef.current.send(int16Array.buffer as ArrayBuffer);
          }
        };

        source.connect(processor);
        // Route through a muted GainNode so ScriptProcessorNode stays active without speaker feedback
        if (typeof audioContext.createGain === 'function') {
          const zeroGain = audioContext.createGain();
          zeroGain.gain.value = 0;
          processor.connect(zeroGain);
          zeroGain.connect(audioContext.destination);
        } else {
          processor.connect(audioContext.destination);
        }
        processorRef.current = processor;
      } catch (audioErr: unknown) {
        if (import.meta.env.DEV) {
          console.error('AudioContext initialization failed:', audioErr);
        }
        cleanupAudioResources();
        const details = getVoiceErrorDetailsForState('AUDIO_INITIALIZATION_FAILED')!;
        setState((prev) => ({
          ...prev,
          connectionStatus: 'disconnected',
          audioState: 'ERROR',
          permissionState: 'AUDIO_INITIALIZATION_FAILED',
          micPermissionDenied: false,
          voiceError: details.message,
          errorDetails: details,
        }));
        return;
      }

      // 6. Start backend voice session, request short-lived WS ticket, & connect WebSocket
      try {
        const backendUrl = API_BASE_URL;
        const token = await getTokenRef.current();
        const startResp = await fetch(`${backendUrl}/api/voice/session/${sessionId}/start`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!startResp.ok) {
          throw new Error(`Voice session start failed (${startResp.status})`);
        }

        const ticketResp = await fetch(`${backendUrl}/api/voice/session/${sessionId}/ws-ticket`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!ticketResp.ok) {
          throw new Error(`Voice WebSocket ticket request failed (${ticketResp.status})`);
        }
        const ticketData = (await ticketResp.json()) as { ticket?: string };
        if (!ticketData?.ticket) {
          throw new Error('Voice WebSocket ticket missing in response');
        }

        await new Promise<void>((resolve, reject) => {
          const wsUrl = backendUrl.replace(/^http/, 'ws') + `/api/voice/socket?sessionId=${sessionId}`;

          setState((prev) => ({ ...prev, connectionStatus: 'connecting' }));
          const ws = new WebSocket(wsUrl, [`ticket.${ticketData.ticket}`]);
          wsRef.current = ws;

          ws.onopen = () => {
            turnStartTimeRef.current = new Date().toISOString();
            setState((prev) => ({
              ...prev,
              connectionStatus: 'connected',
              permissionState: 'READY',
              audioState: optionsRef.current?.autoTurnProcessing ? 'PREPARING' : 'LISTENING',
              isListening: !optionsRef.current?.autoTurnProcessing,
              micPermissionDenied: false,
              voiceError: null,
              errorDetails: null,
            }));
            resolve();
          };

          ws.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              switch (data.type) {
                case 'TRANSCRIPT': {
                  const incoming = data.data?.transcript || '';
                  if (stateRef.current.isSpeaking && incoming.trim().length > 0 && !stateRef.current.isMuted) {
                    interruptAiSpeech();
                  }
                  setState((prev) => ({
                    ...prev,
                    transcript: incoming,
                    isListening: !data.data?.isFinal,
                  }));
                  if (incoming.trim().length > 0) {
                    if (data.data?.isFinal) {
                      scheduleTurnCompletion();
                    } else {
                      clearSilenceTimer();
                    }
                  }
                  break;
                }
                case 'USER_PAUSED':
                case 'SILENCE_DETECTED':
                  if (stateRef.current.transcript.trim().length > 0) {
                    scheduleTurnCompletion(400);
                  }
                  break;
                case 'AI_SPEAKING':
                  setState((prev) => ({ ...prev, isSpeaking: true, isListening: false, audioState: 'AI_SPEAKING' }));
                  break;
                case 'AI_FINISHED':
                  setState((prev) => ({
                    ...prev,
                    isSpeaking: false,
                    isListening: !prev.isMuted,
                    audioState: prev.isMuted ? 'PAUSED' : 'LISTENING',
                  }));
                  break;
                case 'USER_STARTED':
                  if (stateRef.current.isSpeaking && !stateRef.current.isMuted) {
                    interruptAiSpeech();
                  } else {
                    setState((prev) => ({ ...prev, isListening: true, audioState: 'LISTENING' }));
                  }
                  break;
                case 'CONNECTION_LOST':
                  setState((prev) => ({ ...prev, connectionStatus: 'connecting' }));
                  break;
                case 'CONNECTION_RESTORED':
                  setState((prev) => ({ ...prev, connectionStatus: 'connected', voiceError: null, errorDetails: null }));
                  break;
                case 'STAGE_CHANGED':
                  if (data.data?.stageState) {
                    setState((prev) => ({ ...prev, stageState: data.data.stageState }));
                  }
                  break;
                case 'TIME_WARNING':
                  if (data.data) {
                    setState((prev) => ({
                      ...prev,
                      timeWarning: {
                        remainingMs: Number(data.data.remainingMs) || 0,
                        message: String(data.data.message || 'Approaching the end of the interview.'),
                      },
                    }));
                  }
                  break;
                case 'SESSION_PAUSED':
                  setState((prev) => ({
                    ...prev,
                    audioState: 'PAUSED',
                    interviewState: 'PAUSED',
                    isListening: false,
                    ...(data.data?.timing ? { timing: data.data.timing } : {}),
                  }));
                  break;
                case 'SESSION_RESUMED':
                  setState((prev) => ({
                    ...prev,
                    audioState: prev.isMuted ? 'PAUSED' : 'LISTENING',
                    interviewState: prev.isMuted ? 'PAUSED' : 'LISTENING',
                    isListening: !prev.isMuted,
                    ...(data.data?.timing ? { timing: data.data.timing } : {}),
                  }));
                  break;
                case 'INTERVIEW_COMPLETED':
                  isCompletedRef.current = true;
                  setState((prev) => ({
                    ...prev,
                    conversationalPhase: 'COMPLETED',
                    interviewState: 'COMPLETED',
                  }));
                  break;
                case 'Error': {
                  if (import.meta.env.DEV) {
                    console.error('Voice Socket Error:', data.message);
                  }
                  const details = getVoiceErrorDetailsForState('CONNECTION_ERROR')!;
                  setState((prev) => ({
                    ...prev,
                    connectionStatus: 'error',
                    audioState: 'ERROR',
                    permissionState: 'CONNECTION_ERROR',
                    micPermissionDenied: false,
                    voiceError: details.message,
                    errorDetails: details,
                  }));
                  break;
                }
              }
            } catch (e) {
              if (import.meta.env.DEV) {
                console.error('Error parsing WebSocket message', e);
              }
            }
          };

          ws.onclose = () => {
            setState((prev) => ({
              ...prev,
              connectionStatus: 'disconnected',
              permissionState:
                prev.permissionState === 'RECORDING' || prev.permissionState === 'READY' ? 'IDLE' : prev.permissionState,
            }));
          };

          ws.onerror = (e) => {
            const details = getVoiceErrorDetailsForState('CONNECTION_ERROR')!;
            setState((prev) => ({
              ...prev,
              connectionStatus: 'error',
              audioState: 'ERROR',
              permissionState: 'CONNECTION_ERROR',
              micPermissionDenied: false,
              voiceError: details.message,
              errorDetails: details,
            }));
            reject(e);
          };
        });
      } catch (connErr: unknown) {
        if (import.meta.env.DEV) {
          console.error('Voice WebSocket/backend error:', connErr);
        }
        cleanupAudioResources();
        disconnectWebSocket();
        const details = getVoiceErrorDetailsForState('CONNECTION_ERROR')!;
        setState((prev) => ({
          ...prev,
          connectionStatus: 'error',
          audioState: 'ERROR',
          permissionState: 'CONNECTION_ERROR',
          micPermissionDenied: false,
          voiceError: details.message,
          errorDetails: details,
        }));
      }
    } finally {
      isStartingRef.current = false;
    }
  }, [sessionId, cleanupAudioResources, disconnectWebSocket, interruptAiSpeech, scheduleTurnCompletion, clearSilenceTimer]);

  const stopVoice = useCallback(async () => {
    isStartingRef.current = false;
    cleanupAudioResources();
    disconnectWebSocket();
    setState((prev) => ({
      ...prev,
      interviewState: 'READY',
      audioState: 'PREPARING',
      isSpeaking: false,
      isListening: false,
      permissionState: 'IDLE',
      voiceError: null,
      errorDetails: null,
    }));

    if (sessionId) {
      const backendUrl = API_BASE_URL;
      getTokenRef
        .current()
        .then((token) => {
          fetch(`${backendUrl}/api/voice/session/${sessionId}/stop`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }).catch(() => {});
        })
        .catch(() => {});
    }
  }, [sessionId, cleanupAudioResources, disconnectWebSocket]);

  const startAnswer = async () => {
    if (!sessionId) return;
    turnStartTimeRef.current = new Date().toISOString();
    const backendUrl = API_BASE_URL;
    const token = await getToken();
    await fetch(`${backendUrl}/api/voice/session/${sessionId}/start-answer`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(console.error);
    setState((prev) => ({
      ...prev,
      interviewState: 'LISTENING',
      audioState: 'LISTENING',
      permissionState: 'RECORDING',
      isListening: true,
      transcript: '',
    }));
  };

  const finishAnswer = async () => {
    if (!sessionId) return;
    clearSilenceTimer();
    setState((prev) => ({
      ...prev,
      interviewState: 'SUBMITTING',
      audioState: 'PROCESSING',
      isListening: false,
      permissionState: prev.connectionStatus === 'connected' ? 'READY' : prev.permissionState,
    }));
    const backendUrl = API_BASE_URL;
    const token = await getToken();
    await fetch(`${backendUrl}/api/voice/session/${sessionId}/finish-answer`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(console.error);
    if (optionsRef.current?.onFinishAnswer) {
      optionsRef.current.onFinishAnswer(stateRef.current.transcript);
    }
  };

  const restartAnswer = async () => {
    if (!sessionId) return;
    clearSilenceTimer();
    const backendUrl = API_BASE_URL;
    const token = await getToken();
    await fetch(`${backendUrl}/api/voice/session/${sessionId}/restart-answer`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(console.error);
    setState((prev) => ({
      ...prev,
      transcript: '',
      interviewState: 'LISTENING',
      audioState: 'LISTENING',
      isListening: true,
    }));
  };

  const nextQuestion = async () => {
    if (!sessionId) return;
    setState((prev) => ({ ...prev, interviewState: 'NEXT_QUESTION', audioState: 'PROCESSING' }));
    const backendUrl = API_BASE_URL;
    const token = await getToken();
    await fetch(`${backendUrl}/api/voice/session/${sessionId}/next-question`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(console.error);
    if (optionsRef.current?.onNextQuestion) {
      optionsRef.current.onNextQuestion();
    }
    setState((prev) => ({ ...prev, transcript: '', interviewState: 'READY' }));
  };

  const toggleMute = () => {
    setState((prev) => {
      const nextMuted = !prev.isMuted;
      if (nextMuted) {
        clearSilenceTimer();
      }
      return {
        ...prev,
        isMuted: nextMuted,
        isListening: !nextMuted && !prev.isSpeaking && prev.connectionStatus === 'connected',
        audioState: nextMuted ? 'PAUSED' : prev.isSpeaking ? 'AI_SPEAKING' : 'LISTENING',
      };
    });
  };

  const replayQuestion = async (text: string) => {
    if (!sessionId) return;
    if (optionsRef.current?.autoTurnProcessing && !text) {
      await submitConversationalTurn('REPEAT');
      return;
    }
    try {
      const backendUrl = API_BASE_URL;
      const token = await getToken();
      const response = await fetch(`${backendUrl}/api/voice/session/${sessionId}/replay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) {
        throw new Error(`Replay request failed with status ${response.status}`);
      }

      const data = await response.json();
      if (data.audio) {
        playAudioBase64(data.audio);
      }
    } catch (error) {
      console.error('Error replaying question:', error);
    }
  };

  // Pause silence timer when browser tab is backgrounded
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearSilenceTimer();
      } else if (stateRef.current.transcript.trim().length > 0 && !stateRef.current.isSpeaking && !stateRef.current.isMuted) {
        scheduleTurnCompletion();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [clearSilenceTimer, scheduleTurnCompletion]);

  useEffect(() => {
    // Cleanup on unmount
    return () => {
      stopVoice();
    };
  }, [sessionId, stopVoice]);

  return {
    ...state,
    startVoice,
    stopVoice,
    startAnswer,
    finishAnswer,
    restartAnswer,
    nextQuestion,
    toggleMute,
    replayQuestion,
    interruptAiSpeech,
    initConversation: () => submitConversationalTurn('INIT'),
    submitTurn: (transcriptText: string) => submitConversationalTurn('USER_RESPONSE', transcriptText),
    repeatCurrentPrompt: () => submitConversationalTurn('REPEAT'),
    pauseConversation: () => submitConversationalTurn('PAUSE'),
    resumeConversation: () => submitConversationalTurn('RESUME'),
    endConversation: () => submitConversationalTurn('END'),
    setInterviewState: (s: InterviewState) => setState((prev) => ({ ...prev, interviewState: s })),
  };
}
