import { useState, useCallback, useEffect, useRef } from 'react';
import { useAuth } from '@clerk/clerk-react';
import type { InterviewReport } from '../../server/src/types/interviewReport';
import { API_BASE_URL } from '../config/api';

export const useInterviewReport = (sessionId?: string) => {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const [report, setReport] = useState<InterviewReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [retrying, setRetrying] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const token = await getTokenRef.current();
      const res = await fetch(`${API_BASE_URL}/api/interview-reports/session/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        if (res.status === 401) {
          throw new Error('Please sign in to view your interview report.');
        }
        if (res.status === 403) {
          throw new Error('You do not have permission to view this report.');
        }
        if (res.status === 404) {
          throw new Error('Report not found or still generating.');
        }
        throw new Error(body?.error || 'Failed to load report');
      }
      const data = await res.json();
      setReport(data);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch interview report');
    } finally {
      setLoading(false);
    }
  }, []);

  const retryReport = useCallback(async () => {
    if (!sessionId) return;
    setRetrying(true);
    setError(null);
    try {
      const token = await getTokenRef.current();
      const res = await fetch(`${API_BASE_URL}/api/interview-reports/session/${sessionId}/retry`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || 'Failed to regenerate report');
      }
      const data = await res.json();
      setReport(data);
    } catch (err: any) {
      setError(err.message || 'Failed to regenerate interview report');
    } finally {
      setRetrying(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (sessionId) {
      fetchReport(sessionId);
    }
  }, [sessionId, fetchReport]);

  return {
    report,
    loading,
    retrying,
    error,
    retryReport,
    refresh: () => sessionId && fetchReport(sessionId),
  };
};
