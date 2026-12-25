import { API_BASE_URL } from '../config/api';
import type { CodingDashboardData, CodingProblem, CodingAnalyticsData } from '../types/coding';
import type { ExecutionRequest, ExecutionResult } from '../../server/src/types/execution';

export type CodingErrorKind =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN';

export class CodingApiError extends Error {
  status?: number;
  kind: CodingErrorKind;

  constructor(message: string, kind: CodingErrorKind, status?: number) {
    super(message);
    this.name = 'CodingApiError';
    this.kind = kind;
    this.status = status;
  }
}

function classifyHttpError(status: number, serverMessage?: string): CodingApiError {
  if (status === 401) {
    return new CodingApiError(
      serverMessage || 'Your session has expired. Please sign in again.',
      'UNAUTHORIZED',
      401
    );
  }
  if (status === 403) {
    return new CodingApiError(
      serverMessage || 'You do not have permission to access this resource.',
      'FORBIDDEN',
      403
    );
  }
  if (status === 404) {
    return new CodingApiError(
      serverMessage || 'Requested coding resource was not found.',
      'NOT_FOUND',
      404
    );
  }
  if (status >= 500) {
    return new CodingApiError(
      serverMessage || 'Unexpected server error. Please try again shortly.',
      'SERVER_ERROR',
      status
    );
  }
  return new CodingApiError(
    serverMessage || `Request failed with status ${status}.`,
    'UNKNOWN',
    status
  );
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 15000, signal: externalSignal, ...fetchInit } = options;
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let response: Response;
  try {
    response = await fetch(url, { ...fetchInit, signal: controller.signal });
  } catch (err: any) {
    window.clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    if (timedOut) {
      throw new CodingApiError(
        'The request timed out while contacting the server.',
        'TIMEOUT'
      );
    }
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new CodingApiError(
      'Unable to reach the backend server. Please check that the server is running.',
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }

  let parsed: any;
  try {
    parsed = await response.json();
  } catch {
    if (!response.ok) {
      throw classifyHttpError(response.status);
    }
    throw new CodingApiError('Received invalid JSON from server.', 'INVALID_RESPONSE', response.status);
  }

  if (!response.ok) {
    const msg = parsed?.error || parsed?.message;
    throw classifyHttpError(response.status, typeof msg === 'string' ? msg : undefined);
  }

  return parsed as T;
}

export const codingFrontendService = {
  getDashboardData: async (
    token: string,
    timezone: string,
    signal?: AbortSignal
  ): Promise<CodingDashboardData> => {
    const data = await fetchJsonWithTimeout<{ success?: boolean; data?: CodingDashboardData }>(
      `${API_BASE_URL}/api/coding/dashboard?timezone=${encodeURIComponent(timezone)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal,
      }
    );
    if (!data?.data) {
      throw new CodingApiError('Invalid coding dashboard response.', 'INVALID_RESPONSE');
    }
    return data.data;
  },

  getAnalyticsData: async (
    token: string,
    timezone: string = 'UTC',
    signal?: AbortSignal
  ): Promise<CodingAnalyticsData> => {
    return fetchJsonWithTimeout<CodingAnalyticsData>(
      `${API_BASE_URL}/api/coding/analytics?timezone=${encodeURIComponent(timezone)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal,
      }
    );
  },

  getReadinessData: async (
    token: string,
    timezone: string = 'UTC',
    signal?: AbortSignal
  ): Promise<import('../types/coding').CodingReadinessData> => {
    const data = await fetchJsonWithTimeout<{ data?: import('../types/coding').CodingReadinessData }>(
      `${API_BASE_URL}/api/coding/readiness?timezone=${encodeURIComponent(timezone)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal,
      }
    );
    if (!data?.data) {
      throw new CodingApiError('Invalid coding readiness response.', 'INVALID_RESPONSE');
    }
    return data.data;
  },

  getProblemBySlug: async (
    token: string,
    slug: string,
    signal?: AbortSignal
  ): Promise<CodingProblem> => {
    const data = await fetchJsonWithTimeout<{ data?: CodingProblem }>(
      `${API_BASE_URL}/api/coding/problems/${encodeURIComponent(slug)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal,
      }
    );
    if (!data?.data) {
      throw new CodingApiError('Invalid coding problem response.', 'INVALID_RESPONSE');
    }
    return data.data;
  },

  executeCode: async (token: string, request: ExecutionRequest & { sessionId?: string }): Promise<ExecutionResult> => {
    const response = await fetch(`${API_BASE_URL}/api/coding/execute`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(request)
    });
    
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to execute code');
    }
    return data.data;
  },

  runTests: async (token: string, problemSlug: string, source: string, language: string, sessionId?: string) => {
    const response = await fetch(`${API_BASE_URL}/api/coding/run-tests`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ problemSlug, source, language, sessionId })
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || 'Failed to run tests');
    return data.data;
  },

  submitCode: async (token: string, problemSlug: string, source: string, language: string, sessionId?: string) => {
    const response = await fetch(`${API_BASE_URL}/api/coding/submit`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ problemSlug, source, language, sessionId })
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || 'Failed to submit code');
    return data.data;
  },

  analyzeCode: async (token: string, problemSlug: string, source: string, language: string, sessionId?: string) => {
    const response = await fetch(`${API_BASE_URL}/api/coding/analyze`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ problemSlug, source, language, sessionId })
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || 'Failed to analyze code');
    return data.data as import('../types/coding').AIAnalysisResult;
  },

  getSubmissions: async (token: string, problemSlug?: string) => {
    let url = `${API_BASE_URL}/api/coding/submissions`;
    if (problemSlug) {
      url += `?problemSlug=${encodeURIComponent(problemSlug)}`;
    }
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || 'Failed to fetch submissions');
    return data.data;
  }
};
