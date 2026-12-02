import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { enableNetwork } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  testConnection,
  type FirestoreConnectionState,
} from './config';
import {
  ensureEngineerProfile,
  subscribeToUserClients,
  type ClientAccount,
} from './clientService';
import type { FirebaseSyncIssue, FirebaseSyncState } from '../services/syncNotifications';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  firestoreStatus: FirestoreConnectionState;
  syncState: FirebaseSyncState;
  syncIssue: FirebaseSyncIssue | null;
  clients: ClientAccount[];
  firestoreError: string | null;
  recheckConnection: () => Promise<FirestoreConnectionState>;
  reportSyncInterruption: (message: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState<FirestoreConnectionState>('checking');
  const [syncState, setSyncState] = useState<FirebaseSyncState>('idle');
  const [syncIssue, setSyncIssue] = useState<FirebaseSyncIssue | null>(null);
  const [clients, setClients] = useState<ClientAccount[]>([]);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const serverSyncedOnceRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userRef = useRef<User | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  const reportSyncInterruption = useCallback((message: string) => {
    setFirestoreError(message);
    setSyncState('interrupted');
    setSyncIssue({
      id: `fb_err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      message,
      at: Date.now(),
    });
  }, []);

  const recheckConnection = useCallback(async (attempt = 0): Promise<FirestoreConnectionState> => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const browserOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (browserOnline) {
      try {
        await enableNetwork(db);
      } catch {
        // Ignore if already enabled
      }
    }

    const status = await testConnection();
    setFirestoreStatus(status);
    if (status === 'offline') {
      setSyncState('interrupted');
      if (browserOnline && attempt < 2) {
        retryTimerRef.current = setTimeout(() => {
          void recheckConnection(attempt + 1);
        }, 900);
      }
    } else if (status === 'connected') {
      setFirestoreError(null);
      setSyncIssue(null);
      setSyncState((prev) =>
        prev === 'interrupted' ? (userRef.current ? 'synced' : 'idle') : prev
      );
    }
    return status;
  }, []);

  useEffect(() => {
    void recheckConnection();
  }, [recheckConnection]);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      serverSyncedOnceRef.current = false;
      if (currentUser) {
        setSyncState('syncing');
        void ensureEngineerProfile(
          currentUser.uid,
          currentUser.displayName || currentUser.email || 'Workshop Engineer'
        ).catch((err) => {
          reportSyncInterruption(
            err instanceof Error ? err.message : 'Failed to sync engineer profile with Firebase.'
          );
        });
      } else {
        setClients([]);
        setFirestoreError(null);
        setSyncIssue(null);
        setSyncState('idle');
      }
    });
    return () => unsubAuth();
  }, [reportSyncInterruption]);

  useEffect(() => {
    if (!authReady || !user) return;
    setFirestoreError(null);
    setSyncState('syncing');
    const unsubClients = subscribeToUserClients(
      user.uid,
      (list, meta) => {
        setClients(list);
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        if (meta && !meta.fromCache) {
          serverSyncedOnceRef.current = true;
          setFirestoreStatus('connected');
          setFirestoreError(null);
          setSyncState('synced');
        } else if (meta && meta.fromCache && (offline || meta.hasPendingWrites || serverSyncedOnceRef.current)) {
          setSyncState('interrupted');
          setSyncIssue((prev) =>
            prev && Date.now() - prev.at < 4000
              ? prev
              : {
                  id: `fb_cache_${Date.now()}`,
                  message: meta.hasPendingWrites
                    ? 'Pending client changes queued locally while waiting for Firestore server.'
                    : 'Serving cached client records while Firestore server sync is paused.',
                  at: Date.now(),
                }
          );
        }
      },
      (err) => {
        reportSyncInterruption(err.message);
      }
    );
    return () => unsubClients();
  }, [authReady, user, reportSyncInterruption]);

  const signInWithGoogle = useCallback(async () => {
    setFirestoreError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      reportSyncInterruption(
        err instanceof Error ? err.message : 'Google authentication with Firebase failed.'
      );
      throw err;
    }
  }, [reportSyncInterruption]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setClients([]);
    setSyncIssue(null);
    setSyncState('idle');
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        firestoreStatus,
        syncState,
        syncIssue,
        clients,
        firestoreError,
        recheckConnection,
        reportSyncInterruption,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
