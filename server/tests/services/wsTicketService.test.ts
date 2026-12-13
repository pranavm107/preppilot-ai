import { describe, it, expect } from 'vitest';
import {
  issueWsTicket,
  consumeWsTicket,
  hashWsTicket,
  WsTicketRecord,
  WsTicketStore,
} from '../../src/services/voice/wsTicketService';

function createAtomicMemoryStore(): { store: WsTicketStore; records: Map<string, WsTicketRecord> } {
  const records = new Map<string, WsTicketRecord>();
  const store: WsTicketStore = {
    async create(record: WsTicketRecord) {
      records.set(record.ticketHash, { ...record });
    },
    async consumeAtomically(ticketHash, validate) {
      // Synchronous read-check-write within JS event loop simulates Firestore transaction atomicity
      const current = records.get(ticketHash) ?? null;
      const nowMs = Date.now();
      const result = validate(current ? { ...current } : null, nowMs);
      if (result.ok && current) {
        records.set(ticketHash, { ...current, usedAtMs: nowMs });
      }
      return result;
    },
    async cleanupExpired(nowMs: number, limit = 10) {
      let deleted = 0;
      for (const [key, rec] of records.entries()) {
        if (rec.expiresAtMs < nowMs) {
          records.delete(key);
          deleted += 1;
          if (deleted >= limit) break;
        }
      }
      return deleted;
    },
  };
  return { store, records };
}

describe('WsTicketService - Short-Lived Single-Use WebSocket Tickets', () => {
  it('issues a cryptographically random ticket, hashes it at rest, and sets 30-60s TTL', async () => {
    const { store, records } = createAtomicMemoryStore();
    const issued = await issueWsTicket(
      { userId: 'user_1', sessionId: 'sess_1', endpoint: 'voice' },
      store
    );

    expect(issued.ticket.length).toBeGreaterThanOrEqual(32);
    expect(issued.expiresInSeconds).toBeGreaterThanOrEqual(30);
    expect(issued.expiresInSeconds).toBeLessThanOrEqual(60);

    const hash = hashWsTicket(issued.ticket);
    const stored = records.get(hash);
    expect(stored).toBeDefined();
    expect(stored?.userId).toBe('user_1');
    expect(stored?.sessionId).toBe('sess_1');
    expect(stored?.endpoint).toBe('voice');
    expect(stored?.usedAtMs).toBeNull();
    expect(stored?.expiresAt).toBeDefined();
    expect(stored?.expiresAt.toMillis()).toBe(stored?.expiresAtMs);
    expect(JSON.stringify(stored)).not.toContain(issued.ticket);
  });

  it('consumes a valid ticket once and rejects subsequent replay', async () => {
    const { store } = createAtomicMemoryStore();
    const issued = await issueWsTicket(
      { userId: 'user_1', sessionId: 'sess_1', endpoint: 'voice' },
      store
    );

    const first = await consumeWsTicket(
      issued.ticket,
      { expectedEndpoint: 'voice', expectedSessionId: 'sess_1' },
      store
    );
    expect(first).toEqual({
      ok: true,
      userId: 'user_1',
      sessionId: 'sess_1',
      endpoint: 'voice',
    });

    const replay = await consumeWsTicket(
      issued.ticket,
      { expectedEndpoint: 'voice', expectedSessionId: 'sess_1' },
      store
    );
    expect(replay).toEqual({ ok: false, reason: 'ticket_reused' });
  });

  it('allows only one winner under concurrent consumption attempts', async () => {
    const { store } = createAtomicMemoryStore();
    const issued = await issueWsTicket(
      { userId: 'user_1', sessionId: 'sess_1', endpoint: 'voice' },
      store
    );

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        consumeWsTicket(
          issued.ticket,
          { expectedEndpoint: 'voice', expectedSessionId: 'sess_1' },
          store
        )
      )
    );

    const successes = results.filter((r) => r.ok);
    const reused = results.filter((r) => !r.ok && r.reason === 'ticket_reused');
    expect(successes).toHaveLength(1);
    expect(reused).toHaveLength(4);
  });

  it('rejects expired, missing, invalid, wrong-session, and wrong-endpoint tickets', async () => {
    const { store } = createAtomicMemoryStore();

    const expired = await issueWsTicket(
      { userId: 'user_1', sessionId: 'sess_1', endpoint: 'voice', ttlMs: -1000 },
      store
    );
    expect(
      await consumeWsTicket(expired.ticket, { expectedEndpoint: 'voice', expectedSessionId: 'sess_1' }, store)
    ).toEqual({ ok: false, reason: 'ticket_expired' });

    expect(
      await consumeWsTicket('', { expectedEndpoint: 'voice', expectedSessionId: 'sess_1' }, store)
    ).toEqual({ ok: false, reason: 'missing_ticket' });

    expect(
      await consumeWsTicket('not-a-real-ticket', { expectedEndpoint: 'voice', expectedSessionId: 'sess_1' }, store)
    ).toEqual({ ok: false, reason: 'invalid_ticket' });

    const voiceTicket = await issueWsTicket(
      { userId: 'user_1', sessionId: 'sess_1', endpoint: 'voice' },
      store
    );

    expect(
      await consumeWsTicket(voiceTicket.ticket, { expectedEndpoint: 'deepgram' }, store)
    ).toEqual({ ok: false, reason: 'endpoint_mismatch' });

    expect(
      await consumeWsTicket(voiceTicket.ticket, { expectedEndpoint: 'voice', expectedSessionId: 'sess_other' }, store)
    ).toEqual({ ok: false, reason: 'session_mismatch' });
  });

  it('opportunistically cleans up expired tickets on new ticket issuance without blocking', async () => {
    const { store, records } = createAtomicMemoryStore();
    const expiredHash = hashWsTicket('old-expired-ticket');
    await store.create({
      ticketHash: expiredHash,
      userId: 'user_1',
      sessionId: 'sess_exp',
      endpoint: 'voice',
      createdAtMs: Date.now() - 60_000,
      expiresAtMs: Date.now() - 10_000,
      expiresAt: { toMillis: () => Date.now() - 10_000 } as any,
      usedAtMs: null,
    });
    expect(records.has(expiredHash)).toBe(true);

    const fresh = await issueWsTicket(
      { userId: 'user_1', sessionId: 'sess_fresh', endpoint: 'voice' },
      store
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(records.has(expiredHash)).toBe(false);
    expect(records.has(hashWsTicket(fresh.ticket))).toBe(true);
  });
});

