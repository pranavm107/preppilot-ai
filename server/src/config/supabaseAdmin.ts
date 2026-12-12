import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;

export const getSupabaseAdminConfig = () => {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return {
    url,
    hasUrl: Boolean(url),
    hasServiceRoleKey: Boolean(serviceRoleKey),
    serviceRoleKey,
  };
};

export const isSupabaseAdminConfigured = (): boolean => {
  const { hasUrl, hasServiceRoleKey } = getSupabaseAdminConfig();
  return hasUrl && hasServiceRoleKey;
};

/**
 * Returns a server-only Supabase client authenticated with SUPABASE_SERVICE_ROLE_KEY.
 * Never expose this client or its key to the frontend or logs.
 */
export const getSupabaseAdmin = (): SupabaseClient => {
  if (cachedAdminClient) return cachedAdminClient;

  const { url, serviceRoleKey } = getSupabaseAdminConfig();
  if (!url) {
    throw Object.assign(new Error('SUPABASE_URL is not configured on the backend.'), {
      code: 'SUPABASE_CONFIG_MISSING',
    });
  }
  if (!serviceRoleKey) {
    throw Object.assign(new Error('SUPABASE_SERVICE_ROLE_KEY is not configured on the backend.'), {
      code: 'SUPABASE_SERVICE_KEY_MISSING',
    });
  }

  cachedAdminClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedAdminClient;
};

/**
 * Validates that a storage path is safe (no traversal) and scoped to the expected userId
 * (or matches a legacy flat interview-recording path owned by the interview).
 */
export const validateStoragePath = (
  storagePath: string,
  userId: string,
  options?: { allowLegacyPrefix?: string }
): boolean => {
  if (!storagePath || typeof storagePath !== 'string') return false;
  if (
    storagePath.includes('..') ||
    storagePath.startsWith('/') ||
    storagePath.includes('\\') ||
    storagePath.includes('\0') ||
    storagePath.toLowerCase().includes('%2e')
  ) {
    return false;
  }
  if (storagePath.startsWith(`${userId}/`)) {
    return true;
  }
  if (options?.allowLegacyPrefix && storagePath.startsWith(options.allowLegacyPrefix)) {
    return true;
  }
  return false;
};

/**
 * Extracts a storage path from a legacy Supabase public URL if storagePath is absent.
 */
export const extractLegacyStoragePathFromUrl = (
  url: string | null | undefined,
  bucketName: string
): string | null => {
  if (!url || typeof url !== 'string') return null;
  const marker = `/storage/v1/object/public/${bucketName}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + marker.length).split('?')[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
};
