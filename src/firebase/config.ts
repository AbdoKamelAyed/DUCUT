import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const firebaseMeta = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type FirestoreConnectionState = 'checking' | 'connected' | 'offline';

export function isFirestoreConnectivityError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    const raw = String(error || '').toLowerCase();
    return raw.includes('offline') || raw.includes('unavailable') || raw.includes('network');
  }
  const code =
    'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code.toLowerCase()
      : '';
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return true;
  }
  const message =
    'message' in error && typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message.toLowerCase()
      : String(error).toLowerCase();
  return (
    message.includes('the client is offline') ||
    message.includes('client is offline') ||
    message.includes('unavailable') ||
    message.includes('network') ||
    message.includes('failed to fetch')
  );
}

export async function testConnection(): Promise<FirestoreConnectionState> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'offline';
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('Firestore connection probe timed out (client unavailable).'));
      }, 3500);
    });
    await Promise.race([getDocFromServer(doc(db, 'test', 'connection')), timeoutPromise]);
    return 'connected';
  } catch (error) {
    if (isFirestoreConnectivityError(error)) {
      return 'offline';
    }
    return 'connected';
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
