import { IncomingMessage } from 'http';
import {
  consumeWsTicket,
  WsEndpoint,
  WsTicketValidationResult,
} from '../services/voice/wsTicketService';
import { logger } from '../utils/logger';

export interface WsAuthContext {
  userId: string;
  sessionId: string | null;
  endpoint: WsEndpoint;
}

export type AuthenticatedIncomingMessage = IncomingMessage & {
  wsAuth?: WsAuthContext;
};

/**
 * Extracts a short-lived WebSocket ticket from `Sec-WebSocket-Protocol: ticket.<value>`.
 * Query-parameter tokens (?token=...) and Authorization headers are intentionally NOT supported
 * to prevent credential leakage in URLs, logs, and browser diagnostics.
 */
export function extractWsTicket(req: IncomingMessage): string | null {
  const protocolHeader = req.headers['sec-websocket-protocol'];
  if (typeof protocolHeader !== 'string') {
    return null;
  }

  const protocols = protocolHeader.split(',').map((p) => p.trim());
  for (const proto of protocols) {
    if (proto.startsWith('ticket.')) {
      const ticket = proto.slice('ticket.'.length).trim();
      if (ticket.length > 0) {
        return ticket;
      }
    }
  }

  return null;
}

/**
 * Extracts sessionId from the WebSocket request URL query string (non-secret identifier).
 */
export function extractSessionIdFromRequest(req: IncomingMessage): string | null {
  try {
    const host = req.headers.host || 'localhost';
    const url = new URL(req.url || '', `http://${host}`);
    const sessionId = url.searchParams.get('sessionId');
    return sessionId && sessionId.trim() ? sessionId.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Validates and atomically consumes a single-use WebSocket ticket during upgrade.
 * Never logs tickets, JWTs, or Authorization headers.
 */
export async function authenticateWsUpgrade(
  req: IncomingMessage,
  expectedEndpoint: WsEndpoint
): Promise<WsTicketValidationResult> {
  const ticket = extractWsTicket(req);
  if (!ticket) {
    logger.warn({
      event: 'websocket.auth.rejected',
      endpoint: expectedEndpoint,
      reason: 'missing_ticket',
    });
    return { ok: false, reason: 'missing_ticket' };
  }

  const expectedSessionId =
    expectedEndpoint === 'voice' ? extractSessionIdFromRequest(req) : null;

  const result = await consumeWsTicket(ticket, {
    expectedEndpoint,
    expectedSessionId,
  });

  if (!result.ok) {
    logger.warn({
      event: 'websocket.auth.rejected',
      endpoint: expectedEndpoint,
      reason: result.reason,
    });
  }

  return result;
}
