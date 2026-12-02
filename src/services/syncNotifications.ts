import type { Language } from '../types/domain';
import type { FirestoreConnectionState } from '../firebase/config';

export type ToastType = 'info' | 'success' | 'warning' | 'error';
export type ToastSource = 'app' | 'network' | 'firebase';

export interface ToastOptions {
  title?: string;
  source?: ToastSource;
  key?: string;
  durationMs?: number;
}

export interface ToastNotification {
  id: string;
  key?: string;
  title?: string;
  message: string;
  type: ToastType;
  source: ToastSource;
  durationMs: number;
  createdAt: number;
}

export type FirebaseSyncState = 'idle' | 'syncing' | 'synced' | 'interrupted';

export interface FirebaseSyncIssue {
  id: string;
  message: string;
  at: number;
}

export const MAX_VISIBLE_TOASTS = 4;

export function getDefaultToastDuration(type: ToastType): number {
  return type === 'error' || type === 'warning' ? 6800 : 4800;
}

export function enqueueToastItem(
  current: ToastNotification[],
  incoming: ToastNotification,
  maxVisible = MAX_VISIBLE_TOASTS
): { next: ToastNotification[]; evictedIds: string[] } {
  const evictedIds: string[] = [];
  const withoutSameKey = incoming.key
    ? current.filter((item) => {
        if (item.key === incoming.key) {
          evictedIds.push(item.id);
          return false;
        }
        return true;
      })
    : [...current];

  const combined = [...withoutSameKey, incoming];
  if (combined.length <= maxVisible) {
    return { next: combined, evictedIds };
  }

  const overflowCount = combined.length - maxVisible;
  for (let i = 0; i < overflowCount; i += 1) {
    evictedIds.push(combined[i].id);
  }
  return {
    next: combined.slice(overflowCount),
    evictedIds,
  };
}

export function removeToastById(
  current: ToastNotification[],
  id: string
): ToastNotification[] {
  return current.filter((item) => item.id !== id);
}

export function getToastSourceLabel(
  source: ToastSource,
  type: ToastType,
  lang: Language
): string {
  if (lang === 'ar') {
    if (source === 'network') {
      return type === 'warning' || type === 'error' ? 'الشبكة · غير متصل' : 'الشبكة · متصل';
    }
    if (source === 'firebase') {
      return type === 'warning' || type === 'error'
        ? 'مزامنة Firebase · منقطع'
        : 'مزامنة Firebase · نشط';
    }
    return 'النظام الهندسي';
  }

  if (source === 'network') {
    return type === 'warning' || type === 'error' ? 'Network · Offline' : 'Network · Online';
  }
  if (source === 'firebase') {
    return type === 'warning' || type === 'error'
      ? 'Firebase Sync · Interrupted'
      : 'Firebase Sync · Active';
  }
  return 'TIMIS Workspace';
}

export function formatFirestoreInterruptionReason(rawError: string | null | undefined): string {
  if (!rawError) {
    return 'Unable to reach Firebase Firestore backend.';
  }
  const trimmed = rawError.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: unknown;
        operationType?: unknown;
        path?: unknown;
      };
      const base =
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : 'Firestore request failed';
      const pathPart =
        typeof parsed.path === 'string' && parsed.path.trim()
          ? ` (${parsed.path.trim()})`
          : '';
      return `${base}${pathPart}`;
    } catch {
      // fall through to raw message
    }
  }
  return trimmed;
}

export function buildNetworkToastPayload(
  isOnline: boolean,
  lang: Language
): Omit<ToastNotification, 'id' | 'createdAt'> {
  if (!isOnline) {
    return {
      key: 'network-status',
      source: 'network',
      type: 'warning',
      durationMs: 7000,
      title: lang === 'ar' ? 'انقطع الاتصال بالشبكة' : 'Network Connection Lost',
      message:
        lang === 'ar'
          ? 'تم التبديل إلى الوضع المحلي. يتم حفظ التغييرات في IndexedDB وتوقفت مزامنة Firebase مؤقتًا.'
          : 'You are offline. Local IndexedDB storage remains active while cloud sync is paused.',
    };
  }
  return {
    key: 'network-status',
    source: 'network',
    type: 'success',
    durationMs: 6500,
    title: lang === 'ar' ? 'تمت استعادة اتصال الشبكة' : 'Network Connection Restored',
    message:
      lang === 'ar'
        ? 'عاد الاتصال بالإنترنت. جارٍ إعادة التحقق من مزامنة Firebase السحابية.'
        : 'Back online. Reconnecting workspace sync with Firebase Firestore.',
  };
}

export function buildFirebaseSyncToastPayload(params: {
  lang: Language;
  kind: 'interrupted' | 'restored';
  reason?: string | null;
}): Omit<ToastNotification, 'id' | 'createdAt'> {
  const { lang, kind, reason } = params;
  if (kind === 'interrupted') {
    const cleanReason = formatFirestoreInterruptionReason(reason);
    return {
      key: 'firebase-sync-status',
      source: 'firebase',
      type: 'error',
      durationMs: 7500,
      title: lang === 'ar' ? 'انقطاع مزامنة Firebase' : 'Firebase Sync Interrupted',
      message:
        lang === 'ar'
          ? `تعذر إكمال المزامنة السحابية: ${cleanReason}`
          : `Cloud sync interrupted: ${cleanReason}`,
    };
  }
  return {
    key: 'firebase-sync-status',
    source: 'firebase',
    type: 'success',
    durationMs: 6500,
    title: lang === 'ar' ? 'استئناف مزامنة Firebase' : 'Firebase Sync Restored',
    message:
      lang === 'ar'
        ? 'تمت إعادة الاتصال بقاعدة بيانات Firebase واستئناف المزامنة بنجاح.'
        : 'Reconnected to Firebase Firestore. Cloud client synchronization resumed.',
  };
}

export function evaluateFirebaseSyncTransition(params: {
  prevFirestoreStatus: FirestoreConnectionState;
  nextFirestoreStatus: FirestoreConnectionState;
  prevSyncState: FirebaseSyncState;
  nextSyncState: FirebaseSyncState;
  lastIssueId: string | null;
  currentIssue: FirebaseSyncIssue | null;
}): {
  event: 'interrupted' | 'restored' | null;
  reason?: string;
  handledIssueId: string | null;
} {
  const {
    prevFirestoreStatus,
    nextFirestoreStatus,
    prevSyncState,
    nextSyncState,
    lastIssueId,
    currentIssue,
  } = params;

  if (currentIssue && currentIssue.id !== lastIssueId) {
    return {
      event: 'interrupted',
      reason: currentIssue.message,
      handledIssueId: currentIssue.id,
    };
  }

  if (prevSyncState !== 'interrupted' && nextSyncState === 'interrupted') {
    return {
      event: 'interrupted',
      reason: currentIssue?.message || 'Firestore connection or listener stream was interrupted.',
      handledIssueId: currentIssue?.id ?? lastIssueId,
    };
  }

  if (prevFirestoreStatus !== 'offline' && nextFirestoreStatus === 'offline') {
    return {
      event: 'interrupted',
      reason: 'Firebase Firestore client is currently offline.',
      handledIssueId: currentIssue?.id ?? lastIssueId,
    };
  }

  const recoveredFromSync = prevSyncState === 'interrupted' && nextSyncState === 'synced';
  const recoveredFromOffline =
    prevFirestoreStatus === 'offline' && nextFirestoreStatus === 'connected';

  if ((recoveredFromSync || recoveredFromOffline) && nextFirestoreStatus === 'connected') {
    return {
      event: 'restored',
      handledIssueId: currentIssue?.id ?? lastIssueId,
    };
  }

  return {
    event: null,
    handledIssueId: lastIssueId,
  };
}
