import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import http from 'http';
import WebSocket from 'ws';
import { EventEmitter } from 'events';

const ticketRecords = new Map<string, any>();

vi.mock('../../src/config/firebaseAdmin', () => ({
  db: {
    collection: vi.fn(() => ({
      doc: vi.fn((id: string) => ({
        set: vi.fn(async (data: any) => {
          ticketRecords.set(id, { ...data });
        }),
      })),
    })),
    runTransaction: vi.fn(async (fn: any) => {
      const tx = {
        get: async (docRef: any) => {
          // Find by matching key or inspect last created
          const key = (docRef as any).__id;
          const data = ticketRecords.get(key);
          return { exists: !!data, data: () => data };
        },
        update: (docRef: any, updates: any) => {
          const key = (docRef as any).__id;
          const existing = ticketRecords.get(key);
          if (existing) ticketRecords.set(key, { ...existing, ...updates });
        },
      };
      return fn(tx);
    }),
  },
}));

vi.mock('../../src/services/runtime/sessionStorageService', () => ({
  getInterviewSessionById: vi.fn(),
}));

vi.mock('../../src/utils/logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('../../src/services/voice/voiceSessionService', () => {
  return {
    VoiceSessionService: class extends EventEmitter {
      sessionId: string;
      constructor(sessionId: string) {
        super();
        this.sessionId = sessionId;
      }
      startSession = vi.fn().mockResolvedValue(undefined);
      stopSession = vi.fn();
      processAudioChunk = vi.fn();
      speak = vi.fn().mockResolvedValue(Buffer.from('audio'));
      clearTranscript = vi.fn();
      getCurrentTranscript = vi.fn(() => '');
      getSession = vi.fn(() => ({ id: 'vs_1', sessionId: this.sessionId, status: 'ACTIVE' }));
    },
  };
});

import { db } from '../../src/config/firebaseAdmin';
import { logger } from '../../src/utils/logger';
import { getInterviewSessionById } from '../../src/services/runtime/sessionStorageService';
import {
  startVoiceSession,
  stopVoiceSession,
  issueVoiceWsTicket,
  issueDeepgramWsTicket,
} from '../../src/controllers/voiceController';
import { setupVoiceSocket } from '../../src/websocket/voiceSocketHandler';
import { attachWebSocketUpgradeHandler } from '../../src/websocket/upgradeHandler';
import { setupDeepgramSocket } from '../../src/websocket/deepgramSocket';

function mockRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

function expectUpgradeRejected(url: string, expectedStatus: number, protocols?: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const ws = protocols ? new WebSocket(url, protocols) : new WebSocket(url);
    ws.on('unexpected-response', (_req, res) => {
      try { ws.terminate(); } catch {}
      if (res.statusCode === expectedStatus) {
        resolve();
      } else {
        reject(new Error(`Expected ${expectedStatus}, got ${res.statusCode}`));
      }
    });
    ws.on('open', () => {
      ws.terminate();
      reject(new Error(`Expected HTTP ${expectedStatus} rejection, but WebSocket opened`));
    });
    ws.on('error', () => {});
  });
}

describe('Voice Controller & WebSocket Short-Lived Ticket Auth', () => {
  let server: http.Server;
  let port: number;
  let teardown: () => void;

  beforeEach(async () => {
    vi.clearAllMocks();
    ticketRecords.clear();
    (db.collection as any).mockImplementation(() => ({
      doc: (id: string) => ({
        __id: id,
        set: async (data: any) => {
          ticketRecords.set(id, { ...data });
        },
      }),
    }));

    (getInterviewSessionById as any).mockResolvedValue({
      id: 'sess_auth_1',
      userId: 'user_owner',
      interviewId: 'int_1',
    });

    server = http.createServer();
    const voiceWs = setupVoiceSocket(server);
    const deepgramWs = setupDeepgramSocket(server);
    teardown = attachWebSocketUpgradeHandler(server, { voiceWs, deepgramWs });
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    port = (server.address() as any).port;
  });

  afterEach(async () => {
    teardown();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('enforces auth & ownership on ticket issuance and never returns JWTs', async () => {
    const resUnauth = mockRes();
    await issueVoiceWsTicket({ params: { sessionId: 'sess_auth_1' } } as any, resUnauth);
    expect(resUnauth.status).toHaveBeenCalledWith(401);

    const resForbidden = mockRes();
    await issueVoiceWsTicket(
      { params: { sessionId: 'sess_auth_1' }, auth: () => ({ userId: 'user_attacker' }) } as any,
      resForbidden
    );
    expect(resForbidden.status).toHaveBeenCalledWith(403);

    const resOwner = mockRes();
    await issueVoiceWsTicket(
      { params: { sessionId: 'sess_auth_1' }, auth: () => ({ userId: 'user_owner' }) } as any,
      resOwner
    );
    const payload = resOwner.json.mock.calls[0][0];
    expect(payload.ticket).toBeTruthy();
    expect(payload.expiresInSeconds).toBe(45);

    const resDgUnauth = mockRes();
    await issueDeepgramWsTicket({} as any, resDgUnauth);
    expect(resDgUnauth.status).toHaveBeenCalledWith(401);
  });

  it('rejects query-param JWTs, missing tickets, reused tickets, and wrong session/endpoint; allows fresh ticket refresh without logging credentials', async () => {
    // Start active voice session for owner
    const resStart = mockRes();
    await startVoiceSession(
      { params: { sessionId: 'sess_auth_1' }, auth: () => ({ userId: 'user_owner' }) } as any,
      resStart
    );
    expect(resStart.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

    // 1. Missing ticket -> 401
    await expectUpgradeRejected(`ws://localhost:${port}/api/voice/socket?sessionId=sess_auth_1`, 401);

    // 2. Query-parameter JWT without ticket -> 401
    await expectUpgradeRejected(`ws://localhost:${port}/api/voice/socket?sessionId=sess_auth_1&token=eyJhbGciOiJSUzI1NiJ9.fake.jwt`, 401);

    // 3. Issue valid voice ticket for sess_auth_1
    const resTicket1 = mockRes();
    await issueVoiceWsTicket(
      { params: { sessionId: 'sess_auth_1' }, auth: () => ({ userId: 'user_owner' }) } as any,
      resTicket1
    );
    const ticket1 = resTicket1.json.mock.calls[0][0].ticket as string;

    // 4. Wrong endpoint -> 403
    await expectUpgradeRejected(`ws://localhost:${port}/api/deepgram/socket`, 403, [`ticket.${ticket1}`]);

    // 5. Wrong session -> 403
    await expectUpgradeRejected(`ws://localhost:${port}/api/voice/socket?sessionId=sess_other`, 403, [`ticket.${ticket1}`]);

    // 6. Valid handshake with ticket1 -> opens
    const ws1 = new WebSocket(`ws://localhost:${port}/api/voice/socket?sessionId=sess_auth_1`, [`ticket.${ticket1}`]);
    await new Promise<void>((resolve, reject) => {
      ws1.on('open', () => resolve());
      ws1.on('error', reject);
    });
    ws1.terminate();

    // 7. Reusing ticket1 -> 401
    await expectUpgradeRejected(`ws://localhost:${port}/api/voice/socket?sessionId=sess_auth_1`, 401, [`ticket.${ticket1}`]);

    // 8. Refreshing with a new ticket2 -> opens
    const resTicket2 = mockRes();
    await issueVoiceWsTicket(
      { params: { sessionId: 'sess_auth_1' }, auth: () => ({ userId: 'user_owner' }) } as any,
      resTicket2
    );
    const ticket2 = resTicket2.json.mock.calls[0][0].ticket as string;
    const ws2 = new WebSocket(`ws://localhost:${port}/api/voice/socket?sessionId=sess_auth_1`, [`ticket.${ticket2}`]);
    await new Promise<void>((resolve, reject) => {
      ws2.on('open', () => resolve());
      ws2.on('error', reject);
    });
    ws2.terminate();

    // 9. Verify no ticket or JWT was ever logged
    const allLogs = JSON.stringify([
      (logger.info as any).mock.calls,
      (logger.warn as any).mock.calls,
      (logger.error as any).mock.calls,
    ]);
    expect(allLogs).not.toContain(ticket1);
    expect(allLogs).not.toContain(ticket2);
    expect(allLogs).not.toContain('eyJhbGciOiJSUzI1NiJ9');

    const resStop = mockRes();
    await stopVoiceSession(
      { params: { sessionId: 'sess_auth_1' }, auth: () => ({ userId: 'user_owner' }) } as any,
      resStop
    );
  });
});
