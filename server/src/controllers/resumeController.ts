import { Request, Response } from 'express';
import crypto from 'crypto';
import { getAuth } from '@clerk/express';
import { processResume } from '../services/resumeProcessingService';
import { db } from '../config/firebase.config';
import { doc, getDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { analyzeStructuredResume } from '../services/ai/resumeAnalysisService';
import {
  isSupabaseAdminConfigured,
  extractLegacyStoragePathFromUrl,
  validateStoragePath,
} from '../config/supabaseAdmin';
import {
  uploadResumeObject,
  createResumeSignedUrl,
  deleteResumeObject,
  DEFAULT_SIGNED_URL_TTL_SECONDS,
} from '../services/storageService';
import { EntitlementService } from '../services/subscription/entitlementService';
import { SubscriptionError } from '../services/subscription/subscriptionService';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;

export const uploadResumeHandler = async (req: Request, res: Response) => {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'Authentication required.',
    });
  }

  if (!isSupabaseAdminConfigured()) {
    return res.status(503).json({
      success: false,
      code: 'SUPABASE_SERVICE_KEY_MISSING',
      message: 'Server storage service key is not configured.',
    });
  }

  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_FILE',
      message: 'A non-empty PDF file is required.',
    });
  }

  if (body.length > 5 * 1024 * 1024) {
    return res.status(400).json({
      success: false,
      code: 'FILE_TOO_LARGE',
      message: 'Resume PDF must be 5MB or less.',
    });
  }

  if (body.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_PDF_FORMAT',
      message: 'Uploaded file is not a valid PDF document.',
    });
  }

  const rawResumeId =
    (typeof req.query.resumeId === 'string' && req.query.resumeId) ||
    (typeof req.headers['x-resume-id'] === 'string' && req.headers['x-resume-id']) ||
    crypto.randomUUID();

  if (!SAFE_ID_REGEX.test(rawResumeId)) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_RESUME_ID',
      message: 'Invalid resume identifier.',
    });
  }

  try {
    await EntitlementService.assertCanUploadResume(userId);
    const storagePath = await uploadResumeObject(userId, rawResumeId, body, 'application/pdf');
    const signedUrl = await createResumeSignedUrl(userId, storagePath, DEFAULT_SIGNED_URL_TTL_SECONDS);

    return res.status(201).json({
      success: true,
      resumeId: rawResumeId,
      storagePath,
      signedUrl,
      expiresInSeconds: DEFAULT_SIGNED_URL_TTL_SECONDS,
    });
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
      });
    }
    console.error('Error in uploadResumeHandler:', error?.message || error);
    const statusCode =
      error?.code === 'FORBIDDEN' ? 403 :
      error?.code === 'INVALID_STORAGE_PATH' ? 400 : 500;
    return res.status(statusCode).json({
      success: false,
      code: error?.code || 'STORAGE_UPLOAD_FAILED',
      message: error?.message || 'Failed to upload resume.',
    });
  }
};

export const getResumeSignedUrlHandler = async (req: Request, res: Response) => {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Authentication required.' });
  }

  const { id: resumeId } = req.params;
  if (!resumeId) {
    return res.status(400).json({ success: false, code: 'BAD_REQUEST', message: 'resumeId is required.' });
  }

  try {
    const resumeRef = doc(db, 'resumes', resumeId as string);
    const resumeSnap = await getDoc(resumeRef);
    if (!resumeSnap.exists()) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Resume not found.' });
    }

    const data = resumeSnap.data();
    if (data.userId !== userId) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized access to resume.' });
    }

    if (!isSupabaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'SUPABASE_SERVICE_KEY_MISSING',
        message: 'Server storage service key is not configured.',
      });
    }

    const resolvedPath =
      data.metadata?.storagePath ||
      extractLegacyStoragePathFromUrl(data.metadata?.fileUrl, 'resumes') ||
      `${userId}/${resumeId}.pdf`;

    if (!validateStoragePath(resolvedPath, userId)) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized resume storage path.' });
    }

    if (!isSupabaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'SUPABASE_SERVICE_KEY_MISSING',
        message: 'Server storage service key is not configured.',
      });
    }

    const signedUrl = await createResumeSignedUrl(userId, resolvedPath, DEFAULT_SIGNED_URL_TTL_SECONDS);
    return res.status(200).json({
      success: true,
      signedUrl,
      storagePath: resolvedPath,
      expiresInSeconds: DEFAULT_SIGNED_URL_TTL_SECONDS,
    });
  } catch (error: any) {
    console.error('Error in getResumeSignedUrlHandler:', error?.message || error);
    const statusCode =
      error?.code === 'FORBIDDEN' ? 403 :
      error?.code === 'RESUME_FILE_NOT_FOUND' ? 404 : 500;
    const safeMessage =
      error?.code === 'RESUME_FILE_NOT_FOUND'
        ? 'Resume PDF file is missing from storage. Please re-upload your resume.'
        : error?.code === 'FORBIDDEN'
          ? 'Unauthorized resume storage path.'
          : 'Failed to generate signed resume URL.';
    return res.status(statusCode).json({
      success: false,
      code: error?.code || 'SIGNED_URL_FAILED',
      message: safeMessage,
    });
  }
};

export const deleteResumeHandler = async (req: Request, res: Response) => {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Authentication required.' });
  }

  const { id: resumeId } = req.params;
  if (!resumeId) {
    return res.status(400).json({ success: false, code: 'BAD_REQUEST', message: 'resumeId is required.' });
  }

  try {
    const resumeRef = doc(db, 'resumes', resumeId as string);
    const resumeSnap = await getDoc(resumeRef);
    if (!resumeSnap.exists()) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Resume not found.' });
    }

    const data = resumeSnap.data();
    if (data.userId !== userId) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized access to resume.' });
    }

    if (!isSupabaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'SUPABASE_SERVICE_KEY_MISSING',
        message: 'Server storage service key is not configured.',
      });
    }

    const resolvedPath =
      data.metadata?.storagePath ||
      extractLegacyStoragePathFromUrl(data.metadata?.fileUrl, 'resumes') ||
      `${userId}/${resumeId}.pdf`;

    if (validateStoragePath(resolvedPath, userId)) {
      await deleteResumeObject(userId, resolvedPath);
    }

    await deleteDoc(resumeRef);
    return res.status(200).json({ success: true, message: 'Resume deleted successfully.' });
  } catch (error: any) {
    console.error('Error in deleteResumeHandler:', error?.message || error);
    const statusCode = error?.code === 'FORBIDDEN' ? 403 : 500;
    return res.status(statusCode).json({
      success: false,
      code: error?.code || 'DELETE_RESUME_FAILED',
      message: error?.message || 'Failed to delete resume.',
    });
  }
};

export const processResumeHandler = async (req: Request, res: Response) => {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'Authentication required.',
      retryable: false,
    });
  }

  const { resumeId, fileUrl, storagePath, force } = req.body || {};

  if (!resumeId || (!fileUrl && !storagePath)) {
    return res.status(400).json({ 
      success: false, 
      code: 'BAD_REQUEST', 
      message: 'resumeId and either fileUrl or storagePath are required',
      retryable: false 
    });
  }

  try {
    let targetUrl: string | undefined;
    const candidatePath =
      (typeof storagePath === 'string' && storagePath) ||
      extractLegacyStoragePathFromUrl(fileUrl as string | undefined, 'resumes');

    if (!candidatePath) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_STORAGE_PATH',
        message: 'A valid resume storagePath or Supabase resume URL is required.',
        retryable: false,
      });
    }

    if (!validateStoragePath(candidatePath, userId)) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Unauthorized resume storage path.',
        retryable: false,
      });
    }

    if (!isSupabaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        code: 'SUPABASE_SERVICE_KEY_MISSING',
        message: 'Server storage service key is not configured.',
        retryable: false,
      });
    }

    targetUrl = await createResumeSignedUrl(userId, candidatePath, DEFAULT_SIGNED_URL_TTL_SECONDS);

    const result = await processResume(resumeId, targetUrl, {
      force: Boolean(force),
      expectedUserId: userId,
    });

    if (result.duplicate) {
      return res.status(200).json({
        success: true,
        aiSuccess: result.aiSuccess,
        duplicate: true,
        message: result.message || 'Resume processing already handled.',
      });
    }
    
    if (!result.aiSuccess) {
      // Resume parsed successfully but AI failed
      return res.status(200).json({ 
        success: true, 
        aiSuccess: false,
        message: 'Resume parsed successfully, but AI analysis is temporarily unavailable.',
        aiError: result.aiError
      });
    }

    res.status(200).json({ success: true, aiSuccess: true, message: 'Resume processed successfully' });
  } catch (error: any) {
    console.error('Error in processResumeHandler:', error);
    const statusCode =
      error?.code === 'FORBIDDEN' ? 403 :
      error?.code === 'NOT_FOUND' || error?.code === 'RESUME_FILE_NOT_FOUND' ? 404 : 500;
    const structuredError = {
      success: false,
      code: error.code || 'INTERNAL_SERVER_ERROR',
      phase: error.phase || 'PROCESSING',
      message: error.message || 'Failed to process resume',
      retryable: Boolean(error.retryable)
    };
    res.status(statusCode).json(structuredError);
  }
};

export const reanalyzeResumeHandler = async (req: Request, res: Response) => {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Authentication required.' });
  }

  const { id: resumeId } = req.params;
  const { fileUrl } = req.body || {};

  if (!resumeId) {
    return res.status(400).json({ success: false, code: 'BAD_REQUEST', message: 'resumeId is required' });
  }

  try {
    const resumeRef = doc(db, 'resumes', resumeId as string);
    const resumeSnap = await getDoc(resumeRef);

    if (!resumeSnap.exists()) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Resume not found' });
    }

    const data = resumeSnap.data();
    if (data.userId !== userId) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: 'Unauthorized access to resume' });
    }

    // If deterministic structuring hasn't succeeded yet, retry full processing via signed URL from storagePath or legacy Supabase path
    if (!data.analysis?.structuredResume) {
      const candidatePath =
        data.metadata?.storagePath ||
        extractLegacyStoragePathFromUrl(fileUrl || data.metadata?.fileUrl, 'resumes');

      if (!candidatePath) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_STATE',
          message: 'Resume has not been structured yet and no valid storage path is available to retry.',
        });
      }

      if (!validateStoragePath(candidatePath, userId)) {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          message: 'Unauthorized resume storage path.',
        });
      }

      if (!isSupabaseAdminConfigured()) {
        return res.status(503).json({
          success: false,
          code: 'SUPABASE_SERVICE_KEY_MISSING',
          message: 'Server storage service key is not configured.',
        });
      }

      const signedUrl = await createResumeSignedUrl(userId, candidatePath, DEFAULT_SIGNED_URL_TTL_SECONDS);

      const result = await processResume(resumeId as string, signedUrl, {
        force: true,
        expectedUserId: userId,
      });

      if (!result.aiSuccess) {
        return res.status(200).json({
          success: true,
          aiSuccess: false,
          message: 'Resume parsed, but AI analysis is temporarily unavailable.',
          aiError: result.aiError,
        });
      }

      return res.status(200).json({ success: true, aiSuccess: true, message: 'Resume analysis completed successfully.' });
    }

    await updateDoc(resumeRef, {
      'status.state': 'AI_ANALYZING'
    });

    const analyzeStart = performance.now();
    const aiAnalysis = await analyzeStructuredResume(data.analysis.structuredResume, userId);
    const analyzeMs = Math.round(performance.now() - analyzeStart);

    await updateDoc(resumeRef, {
      'analysis.aiAnalysis': aiAnalysis,
      'analysis.processingMetrics.analyzeMs': analyzeMs,
      'status.state': 'AI_COMPLETED',
      'status.lastAnalysisAt': serverTimestamp()
    });

    res.status(200).json({ success: true, aiSuccess: true, message: 'AI Analysis completed successfully.' });
  } catch (error: any) {
    console.error('Error in reanalyzeResumeHandler:', error);
    const errorCode = error.code || 'AI_ANALYSIS_ERROR';
    
    try {
      const resumeRef = doc(db, 'resumes', resumeId as string);
      const existingSnap = await getDoc(resumeRef);
      const hasStructured = Boolean(existingSnap.data()?.analysis?.structuredResume);
      await updateDoc(resumeRef, {
        'status.state': hasStructured ? 'AI_ANALYSIS_FAILED' : 'FAILED',
        'status.lastAnalysisAt': serverTimestamp(),
        'status.error': {
          phase: error.phase || 'ANALYZING',
          code: errorCode,
          message: error.message || 'Failed to generate AI analysis.',
          timestamp: serverTimestamp()
        }
      });
    } catch (updateErr) {
      console.error('Failed to update status on reanalyze failure:', updateErr);
    }

    const statusCode =
      error?.code === 'FORBIDDEN' ? 403 :
      error?.code === 'NOT_FOUND' || error?.code === 'RESUME_FILE_NOT_FOUND' ? 404 : 500;

    res.status(statusCode).json({
      success: false,
      code: errorCode,
      phase: error.phase || 'ANALYZING',
      message: error.message || 'Failed to reanalyze resume.',
      retryable: error.retryable !== false
    });
  }
};
