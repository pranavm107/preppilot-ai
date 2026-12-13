import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

function resolveProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) {
    return envProjectId;
  }

  const localKeyPath = path.join(__dirname, '../../config/serviceAccountKey.json');
  if (fs.existsSync(localKeyPath)) {
    try {
      const sa = JSON.parse(fs.readFileSync(localKeyPath, 'utf8')) as { project_id?: string };
      if (sa.project_id && sa.project_id.trim()) {
        return sa.project_id.trim();
      }
    } catch {
      // Fall through to validation error
    }
  }

  throw new Error(
    'Missing FIREBASE_PROJECT_ID environment variable. Refusing to fall back to a hardcoded Firebase project.'
  );
}

const projectId = resolveProjectId();

const firebaseConfig = {
  projectId,
  ...(process.env.FIREBASE_API_KEY ? { apiKey: process.env.FIREBASE_API_KEY } : {}),
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
  ...(process.env.FIREBASE_MESSAGING_SENDER_ID
    ? { messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID }
    : {}),
  ...(process.env.FIREBASE_APP_ID ? { appId: process.env.FIREBASE_APP_ID } : {}),
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app);
