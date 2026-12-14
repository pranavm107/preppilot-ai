import crypto from 'crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from '../../config/firebaseAdmin';

export type WsEndpoint = 'voice' | 'deepgram';

export interface WsTicketRecord {
  ticketHash: string;
  userId: string;
  sessionId: string | null;
  endpoint: WsEndpoint;
  createdAtMs: number;
  expiresAtMs: number;
  expiresAt: Timestamp;
  usedAtMs: number | null;
}

export interface IssueWsTicketInput {
  userId: string;
  sessionId: string | null;
  endpoint: WsEndpoint;
  ttlMs?: number;
}

export interface IssuedWsTicket {
  ticket: string;
  expiresAt: string;
  expiresInSeconds: number;
}

export interface ValidateWsTicketOptions {
  expectedEndpoint: WsEndpoint;
  expectedSessionId?: string | null;
}

export type WsTicketValidationResult =
  | { ok: true; userId: string; sessionId: string | null; endpoint: WsEndpoint }
  | {
      ok: false;
      reason:
        | 'missing_ticket'
        | 'invalid_ticket'
        | 'ticket_expired'
        | 'ticket_reused'
        | 'endpoint_mismatch'
        | 'session_mismatch'
        | 'storage_error';
    };

export interface WsTicketStore {
  create(record: WsTicketRecord): Promise<void>;
  consumeAtomically(
    ticketHash: string,
    validate: (record: WsTicketRecord | null, nowMs: number) => WsTicketValidationResult
  ): Promise<WsTicketValidationResult>;
  cleanupExpired?(nowMs: number, limit?: number): Promise<number>;
}

const DEFAULT_TICKET_TTL_MS = 45_000; // 45 seconds (within 30-60s window)
const COLLECTION_NAME = 'wsTickets';

export function hashWsTicket(rawTicket: string): string {
  return crypto.createHash('sha256').update(rawTicket).digest('hex');
}

export const firestoreWsTicketStore: WsTicketStore = {
  async create(record: WsTicketRecord): Promise<void> {
    await db.collection(COLLECTION_NAME).doc(record.ticketHash).set(record);
  },

  async consumeAtomically(
    ticketHash: string,
    validate: (record: WsTicketRecord | null, nowMs: number) => WsTicketValidationResult
  ): Promise<WsTicketValidationResult> {
    const docRef = db.collection(COLLECTION_NAME).doc(ticketHash);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const record = snap.exists ? (snap.data() as WsTicketRecord) : null;
      const nowMs = Date.now();
      const result = validate(record, nowMs);
      if (result.ok && record) {
        tx.update(docRef, { usedAtMs: nowMs });
      }
      return result;
    });
  },

  async cleanupExpired(nowMs: number, limit = 10): Promise<number> {
    const snap = await db
      .collection(COLLECTION_NAME)
      .where('expiresAtMs', '<', nowMs)
      .limit(limit)
      .get();
    if (snap.empty) return 0;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    return snap.size;
  },
};

export async function issueWsTicket(
  input: IssueWsTicketInput,
  store: WsTicketStore = firestoreWsTicketStore
): Promise<IssuedWsTicket> {
  const ttlMs = input.ttlMs ?? DEFAULT_TICKET_TTL_MS;
  const nowMs = Date.now();
  const expiresAtMs = nowMs + ttlMs;
  const ticket = crypto.randomBytes(32).toString('base64url');
  const ticketHash = hashWsTicket(ticket);

  const record: WsTicketRecord = {
    ticketHash,
    userId: input.userId,
    sessionId: input.sessionId,
    endpoint: input.endpoint,
    createdAtMs: nowMs,
    expiresAtMs,
    expiresAt: Timestamp.fromMillis(expiresAtMs),
    usedAtMs: null,
  };

  await store.create(record);

  if (store.cleanupExpired) {
    // 5s grace window after expiry so recently expired tickets still report ticket_expired
    void store.cleanupExpired(nowMs - 5000, 10).catch(() => {});
  }

  return {
    ticket,
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresInSeconds: Math.round(ttlMs / 1000),
  };
}

export async function consumeWsTicket(
  rawTicket: string | null | undefined,
  options: ValidateWsTicketOptions,
  store: WsTicketStore = firestoreWsTicketStore
): Promise<WsTicketValidationResult> {
  if (!rawTicket || typeof rawTicket !== 'string' || !rawTicket.trim()) {
    return { ok: false, reason: 'missing_ticket' };
  }

  const ticketHash = hashWsTicket(rawTicket.trim());

  try {
    return await store.consumeAtomically(ticketHash, (record, nowMs) => {
      if (!record) {
        return { ok: false, reason: 'invalid_ticket' };
      }
      if (record.usedAtMs !== null) {
        return { ok: false, reason: 'ticket_reused' };
      }
      if (nowMs > record.expiresAtMs) {
        return { ok: false, reason: 'ticket_expired' };
      }
      if (record.endpoint !== options.expectedEndpoint) {
        return { ok: false, reason: 'endpoint_mismatch' };
      }
      if (
        options.expectedEndpoint === 'voice' &&
        (!options.expectedSessionId || record.sessionId !== options.expectedSessionId)
      ) {
        return { ok: false, reason: 'session_mismatch' };
      }
      return {
        ok: true,
        userId: record.userId,
        sessionId: record.sessionId,
        endpoint: record.endpoint,
      };
    });
  } catch {
    return { ok: false, reason: 'storage_error' };
  }
}

