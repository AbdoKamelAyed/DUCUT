import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  buildFirebaseSyncToastPayload,
  buildNetworkToastPayload,
  enqueueToastItem,
  evaluateFirebaseSyncTransition,
  getDefaultToastDuration,
  removeToastById,
  type ToastNotification,
  type ToastOptions,
  type ToastType,
} from '../services/syncNotifications';
import { useFirebase } from '../firebase/FirebaseContext';
import type { Language } from '../types/domain';

export interface ToastManagerContextValue {
  toasts: ToastNotification[];
  toast: ToastNotification | null;
  notify: (message: string, type?: ToastType, options?: ToastOptions) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
  pauseToast: (id: string) => void;
  resumeToast: (id: string) => void;
}

const ToastManagerContext = createContext<ToastManagerContextValue | null>(null);

interface TimerEntry {
  timeoutId: ReturnType<typeof setTimeout>;
  startedAt: number;
  remainingMs: number;
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const timersRef = useRef<Map<string, TimerEntry>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (entry) {
      clearTimeout(entry.timeoutId);
      timersRef.current.delete(id);
    }
  }, []);

  const scheduleTimer = useCallback(
    (id: string, delayMs: number) => {
      clearTimer(id);
      if (delayMs <= 0) return;
      const startedAt = Date.now();
      const timeoutId = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => removeToastById(prev, id));
      }, delayMs);
      timersRef.current.set(id, {
        timeoutId,
        startedAt,
        remainingMs: delayMs,
      });
    },
    [clearTimer]
  );

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => removeToastById(prev, id));
    },
    [clearTimer]
  );

  const clearToasts = useCallback(() => {
    for (const id of timersRef.current.keys()) {
      clearTimer(id);
    }
    setToasts([]);
  }, [clearTimer]);

  const pauseToast = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (!entry) return;
    clearTimeout(entry.timeoutId);
    const elapsed = Date.now() - entry.startedAt;
    const remainingMs = Math.max(800, entry.remainingMs - elapsed);
    timersRef.current.set(id, {
      ...entry,
      remainingMs,
    });
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      const entry = timersRef.current.get(id);
      if (!entry) return;
      scheduleTimer(id, entry.remainingMs);
    },
    [scheduleTimer]
  );

  const notify = useCallback(
    (message: string, type: ToastType = 'info', options?: ToastOptions): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = options?.durationMs ?? getDefaultToastDuration(type);
      const nextItem: ToastNotification = {
        id,
        key: options?.key,
        title: options?.title,
        message,
        type,
        source: options?.source ?? 'app',
        durationMs,
        createdAt: Date.now(),
      };

      setToasts((prev) => {
        const { next, evictedIds } = enqueueToastItem(prev, nextItem);
        for (const oldId of evictedIds) {
          clearTimer(oldId);
        }
        return next;
      });

      scheduleTimer(id, durationMs);
      return id;
    },
    [clearTimer, scheduleTimer]
  );

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      for (const entry of map.values()) {
        clearTimeout(entry.timeoutId);
      }
      map.clear();
    };
  }, []);

  return (
    <ToastManagerContext.Provider
      value={{
        toasts,
        toast: toasts[toasts.length - 1] ?? null,
        notify,
        dismissToast,
        clearToasts,
        pauseToast,
        resumeToast,
      }}
    >
      {children}
    </ToastManagerContext.Provider>
  );
};

export function useToastManager(): ToastManagerContextValue {
  const ctx = useContext(ToastManagerContext);
  if (!ctx) {
    throw new Error('useToastManager must be used within ToastProvider.');
  }
  return ctx;
}

export const useToast = useToastManager;

export function useNetworkAndFirebaseSyncToasts(lang: Language): void {
  const { notify } = useToastManager();
  const { firestoreStatus, syncState, syncIssue, recheckConnection } = useFirebase();

  const prevOnlineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const bootNetworkCheckedRef = useRef(false);
  const langRef = useRef(lang);
  langRef.current = lang;

  const prevFirestoreStatusRef = useRef(firestoreStatus);
  const prevSyncStateRef = useRef(syncState);
  const handledIssueIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!bootNetworkCheckedRef.current) {
      bootNetworkCheckedRef.current = true;
      if (!navigator.onLine) {
        const payload = buildNetworkToastPayload(false, langRef.current);
        notify(payload.message, payload.type, payload);
      }
    }

    const handleOnline = () => {
      if (prevOnlineRef.current === true) return;
      prevOnlineRef.current = true;
      const payload = buildNetworkToastPayload(true, langRef.current);
      notify(payload.message, payload.type, payload);
      void recheckConnection();
    };

    const handleOffline = () => {
      if (prevOnlineRef.current === false) return;
      prevOnlineRef.current = false;
      const payload = buildNetworkToastPayload(false, langRef.current);
      notify(payload.message, payload.type, payload);
      void recheckConnection();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify, recheckConnection]);

  useEffect(() => {
    const decision = evaluateFirebaseSyncTransition({
      prevFirestoreStatus: prevFirestoreStatusRef.current,
      nextFirestoreStatus: firestoreStatus,
      prevSyncState: prevSyncStateRef.current,
      nextSyncState: syncState,
      lastIssueId: handledIssueIdRef.current,
      currentIssue: syncIssue,
    });

    prevFirestoreStatusRef.current = firestoreStatus;
    prevSyncStateRef.current = syncState;
    handledIssueIdRef.current = decision.handledIssueId;

    if (decision.event) {
      const payload = buildFirebaseSyncToastPayload({
        lang: langRef.current,
        kind: decision.event,
        reason: decision.reason,
      });
      notify(payload.message, payload.type, payload);
    }
  }, [firestoreStatus, syncState, syncIssue, notify]);
}
