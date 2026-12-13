import {
  getSupabaseAdmin,
  isSupabaseAdminConfigured,
  validateStoragePath,
  extractLegacyStoragePathFromUrl,
} from '../config/supabaseAdmin';

export const RESUMES_BUCKET = 'resumes';
export const RECORDINGS_BUCKET = 'interview-recordings';
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export const uploadResumeObject = async (
  userId: string,
  resumeId: string,
  buffer: Buffer,
  contentType = 'application/pdf'
): Promise<string> => {
  const storagePath = `${userId}/${resumeId}.pdf`;
  if (!validateStoragePath(storagePath, userId)) {
    throw Object.assign(new Error('Invalid resume storage path.'), { code: 'INVALID_STORAGE_PATH' });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(RESUMES_BUCKET)
    .upload(storagePath, buffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw Object.assign(new Error(error.message || 'Failed to upload resume to storage.'), {
      code: 'STORAGE_UPLOAD_FAILED',
    });
  }

  return storagePath;
};

export const isStorageObjectNotFoundError = (error: any): boolean => {
  if (!error) return false;
  const msg = typeof error.message === 'string' ? error.message.toLowerCase() : '';
  const status = error.statusCode ?? error.status;
  if (msg.includes('bucket not found')) return false;
  return msg.includes('object not found') || status === 404 || status === '404';
};

export const createResumeSignedUrl = async (
  userId: string,
  storagePath: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<string> => {
  if (!validateStoragePath(storagePath, userId)) {
    throw Object.assign(new Error('Unauthorized or invalid resume storage path.'), {
      code: 'FORBIDDEN',
    });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(RESUMES_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    if (isStorageObjectNotFoundError(error)) {
      throw Object.assign(
        new Error('Resume PDF file is missing from storage. Please re-upload your resume.'),
        { code: 'RESUME_FILE_NOT_FOUND', statusCode: 404 }
      );
    }
    throw Object.assign(new Error('Failed to create signed resume URL.'), {
      code: 'SIGNED_URL_FAILED',
      statusCode: 500,
    });
  }

  return data.signedUrl;
};

export const deleteResumeObject = async (
  userId: string,
  storagePath: string
): Promise<void> => {
  if (!validateStoragePath(storagePath, userId)) {
    throw Object.assign(new Error('Unauthorized or invalid resume storage path.'), {
      code: 'FORBIDDEN',
    });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(RESUMES_BUCKET)
    .remove([storagePath]);

  if (error) {
    console.warn('Could not delete resume object from Supabase storage:', error.message);
  }
};

export const uploadRecordingObject = async (
  userId: string,
  interviewId: string,
  buffer: Buffer,
  contentType = 'video/webm'
): Promise<string> => {
  const storagePath = `${userId}/${interviewId}-${Date.now()}.webm`;
  if (!validateStoragePath(storagePath, userId)) {
    throw Object.assign(new Error('Invalid recording storage path.'), {
      code: 'INVALID_STORAGE_PATH',
    });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(RECORDINGS_BUCKET)
    .upload(storagePath, buffer, {
      contentType,
      cacheControl: '3600',
      upsert: true,
    });

  if (error) {
    throw Object.assign(new Error(error.message || 'Failed to upload recording to storage.'), {
      code: 'STORAGE_UPLOAD_FAILED',
    });
  }

  return storagePath;
};

export const createRecordingSignedUrl = async (
  userId: string,
  interviewId: string,
  storagePathOrLegacyUrl: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<string> => {
  const extractedLegacy = extractLegacyStoragePathFromUrl(storagePathOrLegacyUrl, RECORDINGS_BUCKET);
  const resolvedPath = extractedLegacy || storagePathOrLegacyUrl;

  // Support both new user-scoped paths (${userId}/...) and legacy flat paths (${interviewId}-...)
  if (!validateStoragePath(resolvedPath, userId, { allowLegacyPrefix: `${interviewId}-` })) {
    throw Object.assign(new Error('Unauthorized or invalid recording storage path.'), {
      code: 'FORBIDDEN',
    });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(RECORDINGS_BUCKET)
    .createSignedUrl(resolvedPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw Object.assign(new Error(error?.message || 'Failed to create signed recording URL.'), {
      code: 'SIGNED_URL_FAILED',
    });
  }

  return data.signedUrl;
};
