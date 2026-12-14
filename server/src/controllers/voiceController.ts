import { Request, Response } from 'express';
import { VoiceSessionService } from '../services/voice/voiceSessionService';
import { getInterviewSessionById } from '../services/runtime/sessionStorageService';
import { issueWsTicket } from '../services/voice/wsTicketService';
import { voiceConfig } from '../config/voiceConfig';
import { logger } from '../utils/logger';

interface ActiveVoiceSessionEntry {
  service: VoiceSessionService;
  userId: string;
}

const activeVoiceSessions = new Map<string, ActiveVoiceSessionEntry>();

function getAuthUserId(req: Request): string | null {
  const authReq = req as unknown as { auth?: (() => { userId?: string }) | { userId?: string } };
  if (typeof authReq.auth === 'function') {
    return authReq.auth()?.userId ?? null;
  }
  return authReq.auth?.userId ?? null;
}

async function authorizeSessionOwner(
  req: Request,
  res: Response,
  sessionId: string
): Promise<string | null> {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }

  const existingEntry = activeVoiceSessions.get(sessionId);
  if (existingEntry) {
    if (existingEntry.userId !== userId) {
      res.status(403).json({ error: 'Forbidden' });
      return null;
    }
    return userId;
  }

  const session = await getInterviewSessionById(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return null;
  }
  if (session.userId !== userId) {
    res.status(403).json({ error: 'Forbidden' });
    return null;
  }

  return userId;
}

export const startVoiceSession = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const existing = activeVoiceSessions.get(sessionId);
    if (existing) {
      return res.json({ success: true, session: existing.service.getSession(), reused: true });
    }

    const voiceSessionService = new VoiceSessionService(sessionId);
    activeVoiceSessions.set(sessionId, { service: voiceSessionService, userId });

    await voiceSessionService.startSession();

    logger.info({
      event: 'Voice session started',
      sessionId,
      model: voiceConfig.deepgram.model,
      language: voiceConfig.deepgram.language
    });

    res.json({ success: true, session: voiceSessionService.getSession() });
  } catch (error) {
    logger.error({ event: 'Error starting voice session', error: (error as Error).message });
    res.status(500).json({ error: 'Failed to start voice session' });
  }
};

export const stopVoiceSession = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) {
      return res.json({ success: true, message: 'Voice session was not active' });
    }

    entry.service.stopSession();
    activeVoiceSessions.delete(sessionId);

    res.json({ success: true });
  } catch (error) {
    logger.error({ event: 'Error stopping voice session', error: (error as Error).message });
    res.status(500).json({ error: 'Failed to stop voice session' });
  }
};

export const getVoiceSessionStatus = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) {
      return res.json({ status: 'NOT_FOUND' });
    }

    res.json({ session: entry.service.getSession() });
  } catch (error) {
    logger.error({ event: 'Error getting voice session status', error: (error as Error).message });
    res.status(500).json({ error: 'Failed to get voice session status' });
  }
};

export const replayQuestion = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const { text } = req.body;
    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) {
      return res.status(404).json({ error: 'Voice session not found' });
    }

    const audioBuffer = await entry.service.speak(text);

    if (audioBuffer) {
      res.json({ success: true, audio: audioBuffer.toString('base64') });
    } else {
      res.status(500).json({ error: 'Failed to generate audio' });
    }
  } catch (error) {
    logger.error({ event: 'Error replaying question', error: (error as Error).message });
    res.status(500).json({ error: 'Failed to replay question' });
  }
};

export const startAnswer = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) return res.status(404).json({ error: 'Voice session not found' });

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to start answer' });
  }
};

export const finishAnswer = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) return res.status(404).json({ error: 'Voice session not found' });

    res.json({ success: true, transcript: entry.service.getCurrentTranscript() });
  } catch {
    res.status(500).json({ error: 'Failed to finish answer' });
  }
};

export const restartAnswer = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) return res.status(404).json({ error: 'Voice session not found' });

    entry.service.clearTranscript();
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to restart answer' });
  }
};

export const nextQuestion = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const entry = activeVoiceSessions.get(sessionId);
    if (!entry) return res.status(404).json({ error: 'Voice session not found' });

    entry.service.clearTranscript();
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to fetch next question' });
  }
};

export const getActiveVoiceSession = (sessionId: string): VoiceSessionService | undefined => {
  return activeVoiceSessions.get(sessionId)?.service;
};

export const getActiveVoiceSessionOwner = (sessionId: string): string | undefined => {
  return activeVoiceSessions.get(sessionId)?.userId;
};

export const issueVoiceWsTicket = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = await authorizeSessionOwner(req, res, sessionId);
    if (!userId) return;

    const issued = await issueWsTicket({
      userId,
      sessionId,
      endpoint: 'voice',
    });

    res.json(issued);
  } catch (error) {
    logger.error({
      event: 'Failed to issue voice WebSocket ticket',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to issue WebSocket ticket' });
  }
};

export const issueDeepgramWsTicket = async (req: Request, res: Response) => {
  try {
    const userId = getAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const issued = await issueWsTicket({
      userId,
      sessionId: null,
      endpoint: 'deepgram',
    });

    res.json(issued);
  } catch (error) {
    logger.error({
      event: 'Failed to issue deepgram WebSocket ticket',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    res.status(500).json({ error: 'Failed to issue WebSocket ticket' });
  }
};
