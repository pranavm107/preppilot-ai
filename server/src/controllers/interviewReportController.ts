import { Request, Response } from 'express';
import { getReportBySessionId, listReportsByUser, deleteReport, getReport } from '../services/report/reportStorageService';

function extractAuthUserId(req: Request): string | undefined {
  const authReq = req as unknown as { auth?: (() => { userId?: string }) | { userId?: string } };
  if (typeof authReq.auth === 'function') {
    return authReq.auth()?.userId;
  }
  return authReq.auth?.userId;
}

export const getSessionReport = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = extractAuthUserId(req);

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    let report = await getReportBySessionId(sessionId);
    
    if (!report) {
      // Automatic recovery: If the report was not generated during session completion (e.g. due to rate limits), try to generate it now.
      const { getInterviewSessionById } = await import('../services/runtime/sessionStorageService');
      const session = await getInterviewSessionById(sessionId);
      
      if (session && (session.state === 'COMPLETED' || (session as any).status === 'completed')) {
        if (session.userId !== userId) {
          return res.status(403).json({ error: 'Forbidden' });
        }
        
        const { getInterviewById } = await import('../services/interview/interviewStorageService');
        const interview = await getInterviewById(session.interviewId);
        if (interview) {
          const { generateInterviewReport } = await import('../services/report/reportGenerationService');
          report = await generateInterviewReport(session, interview);
        }
      }
    }
    
    if (!report) {
      return res.status(404).json({ error: 'Report not found for this session.' });
    }

    if (report.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Record report view timestamp for Getting Started checklist progress
    if (!(report as any).viewedAt && report.id) {
      try {
        const { db: adminDb } = await import('../config/firebaseAdmin');
        await adminDb
          .collection('interviewReports')
          .doc(report.id)
          .set({ viewedAt: new Date().toISOString() }, { merge: true });
      } catch {
        // Non-blocking: never fail report retrieval if view tracking fails
      }
    }

    res.json(report);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch report' });
  }
};

export const retrySessionReport = async (req: Request, res: Response) => {
  try {
    const sessionId = req.params.sessionId as string;
    const userId = extractAuthUserId(req);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const existingReport = await getReportBySessionId(sessionId);
    if (existingReport) {
      if (existingReport.userId !== userId) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      return res.json(existingReport);
    }

    const { getInterviewSessionById } = await import('../services/runtime/sessionStorageService');
    const session = await getInterviewSessionById(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (session.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (session.state !== 'COMPLETED' && (session as any).status !== 'completed') {
      return res.status(400).json({ error: 'Interview session is not completed yet' });
    }

    const { getInterviewById } = await import('../services/interview/interviewStorageService');
    const interview = await getInterviewById(session.interviewId);
    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    const { generateInterviewReport } = await import('../services/report/reportGenerationService');
    const report = await generateInterviewReport(session, interview);
    return res.json(report);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to retry report generation' });
  }
};

export const getUserReports = async (req: Request, res: Response) => {
  try {
    // @ts-ignore
    const authReq = req as any;
    const auth = authReq.auth();
    const userId = auth.userId as string | undefined;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Force fetching reports for the authenticated user, ignoring params to prevent IDOR
    const reports = await listReportsByUser(userId);
    res.json(reports);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch user reports' });
  }
};

export const deleteUserReport = async (req: Request, res: Response) => {
  try {
    const reportId = req.params.reportId as string;
    // @ts-ignore
    const authReq = req as any;
    const auth = authReq.auth();
    const userId = auth.userId as string | undefined;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const report = await getReport(reportId);
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }
    
    if (report.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    await deleteReport(reportId);
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete report' });
  }
};
