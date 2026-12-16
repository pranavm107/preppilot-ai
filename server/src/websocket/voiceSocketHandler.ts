import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { getActiveVoiceSession, getActiveVoiceSessionOwner } from '../controllers/voiceController';
import { getInterviewSessionById } from '../services/runtime/sessionStorageService';
import { VoiceEvent } from '../types/voice';
import type { AuthenticatedIncomingMessage } from './wsAuth';

export const setupVoiceSocket = (_server?: HttpServer): WebSocketServer => {
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', async (ws: WebSocket, req) => {
    const auth = (req as AuthenticatedIncomingMessage).wsAuth;
    if (!auth || auth.endpoint !== 'voice') {
      ws.send(JSON.stringify({ type: 'Error', message: 'Unauthorized' }));
      ws.close(4001, 'Unauthorized');
      return;
    }

    const host = req.headers.host || 'localhost';
    const url = new URL(req.url || '', `http://${host}`);
    const sessionId = url.searchParams.get('sessionId');

    if (!sessionId) {
      ws.send(JSON.stringify({ type: 'Error', message: 'Missing sessionId' }));
      ws.close(4000, 'Missing sessionId');
      return;
    }

    if (auth.sessionId !== sessionId) {
      ws.send(JSON.stringify({ type: 'Error', message: 'Forbidden' }));
      ws.close(4003, 'Forbidden');
      return;
    }

    const voiceSessionService = getActiveVoiceSession(sessionId);
    if (!voiceSessionService) {
      ws.send(JSON.stringify({ type: 'Error', message: 'Voice session not active' }));
      ws.close(4004, 'Voice session not active');
      return;
    }

    let ownerUserId = getActiveVoiceSessionOwner?.(sessionId);
    if (!ownerUserId) {
      const dbSession = await getInterviewSessionById(sessionId);
      ownerUserId = dbSession?.userId;
    }

    if (!ownerUserId || ownerUserId !== auth.userId) {
      ws.send(JSON.stringify({ type: 'Error', message: 'Forbidden' }));
      ws.close(4003, 'Forbidden');
      return;
    }

    console.log(`Client connected to voice socket for session ${sessionId}`);

    const handleTranscript = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.TRANSCRIPT, data }));
      }
    };
    const handleSilence = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.USER_PAUSED, data }));
      }
    };
    const handleAiSpeaking = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.AI_SPEAKING }));
      }
    };
    const handleAiFinished = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.AI_FINISHED }));
      }
    };
    const handleUserStarted = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.USER_STARTED }));
      }
    };
    const handleConnectionLost = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.CONNECTION_LOST }));
      }
    };
    const handleConnectionRestored = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.CONNECTION_RESTORED }));
      }
    };
    const handleStageChanged = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.STAGE_CHANGED, data }));
      }
    };
    const handleTimeWarning = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.TIME_WARNING, data }));
      }
    };
    const handleSessionPaused = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.SESSION_PAUSED, data }));
      }
    };
    const handleSessionResumed = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.SESSION_RESUMED, data }));
      }
    };
    const handleInterviewCompleted = (data: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: VoiceEvent.INTERVIEW_COMPLETED, data }));
      }
    };
    const handleError = (err: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: VoiceEvent.ERROR,
          message: err instanceof Error ? err.message : 'Voice service error',
        }));
      }
    };

    voiceSessionService.on(VoiceEvent.TRANSCRIPT, handleTranscript);
    voiceSessionService.on(VoiceEvent.USER_PAUSED, handleSilence);
    voiceSessionService.on(VoiceEvent.AI_SPEAKING, handleAiSpeaking);
    voiceSessionService.on(VoiceEvent.AI_FINISHED, handleAiFinished);
    voiceSessionService.on(VoiceEvent.USER_STARTED, handleUserStarted);
    voiceSessionService.on(VoiceEvent.CONNECTION_LOST, handleConnectionLost);
    voiceSessionService.on(VoiceEvent.CONNECTION_RESTORED, handleConnectionRestored);
    voiceSessionService.on(VoiceEvent.STAGE_CHANGED, handleStageChanged);
    voiceSessionService.on(VoiceEvent.TIME_WARNING, handleTimeWarning);
    voiceSessionService.on(VoiceEvent.SESSION_PAUSED, handleSessionPaused);
    voiceSessionService.on(VoiceEvent.SESSION_RESUMED, handleSessionResumed);
    voiceSessionService.on(VoiceEvent.INTERVIEW_COMPLETED, handleInterviewCompleted);
    voiceSessionService.on(VoiceEvent.ERROR, handleError);

    ws.on('message', (message: Buffer | ArrayBuffer | Buffer[]) => {
      const buffer = Buffer.isBuffer(message) ? message : Buffer.from(message as ArrayBuffer);
      voiceSessionService.processAudioChunk(buffer);
    });

    ws.on('close', () => {
      console.log(`Client disconnected from voice socket for session ${sessionId}`);
      voiceSessionService.off(VoiceEvent.TRANSCRIPT, handleTranscript);
      voiceSessionService.off(VoiceEvent.USER_PAUSED, handleSilence);
      voiceSessionService.off(VoiceEvent.AI_SPEAKING, handleAiSpeaking);
      voiceSessionService.off(VoiceEvent.AI_FINISHED, handleAiFinished);
      voiceSessionService.off(VoiceEvent.USER_STARTED, handleUserStarted);
      voiceSessionService.off(VoiceEvent.CONNECTION_LOST, handleConnectionLost);
      voiceSessionService.off(VoiceEvent.CONNECTION_RESTORED, handleConnectionRestored);
      voiceSessionService.off(VoiceEvent.STAGE_CHANGED, handleStageChanged);
      voiceSessionService.off(VoiceEvent.TIME_WARNING, handleTimeWarning);
      voiceSessionService.off(VoiceEvent.SESSION_PAUSED, handleSessionPaused);
      voiceSessionService.off(VoiceEvent.SESSION_RESUMED, handleSessionResumed);
      voiceSessionService.off(VoiceEvent.INTERVIEW_COMPLETED, handleInterviewCompleted);
      voiceSessionService.off(VoiceEvent.ERROR, handleError);
    });
  });

  return wss;
};
