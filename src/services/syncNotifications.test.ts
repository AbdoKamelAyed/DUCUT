import { describe, expect, it } from 'vitest';
import {
  buildFirebaseSyncToastPayload,
  buildNetworkToastPayload,
  enqueueToastItem,
  evaluateFirebaseSyncTransition,
  formatFirestoreInterruptionReason,
  getDefaultToastDuration,
  getToastSourceLabel,
  MAX_VISIBLE_TOASTS,
  removeToastById,
  type ToastNotification,
} from './syncNotifications';

describe('Network & Firebase Sync Toast Notifications', () => {
  it('builds localized network offline and online toast payloads', () => {
    const offlineEn = buildNetworkToastPayload(false, 'en');
    expect(offlineEn.source).toBe('network');
    expect(offlineEn.type).toBe('warning');
    expect(offlineEn.title).toContain('Lost');

    const onlineEn = buildNetworkToastPayload(true, 'en');
    expect(onlineEn.source).toBe('network');
    expect(onlineEn.type).toBe('success');
    expect(onlineEn.title).toContain('Restored');

    const offlineAr = buildNetworkToastPayload(false, 'ar');
    expect(offlineAr.title).toBeTruthy();
    expect(offlineAr.message).toContain('IndexedDB');
  });

  it('parses structured FirestoreErrorInfo JSON strings cleanly for user display', () => {
    const raw = JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'list',
      path: 'clients/cli_123/projects',
    });
    expect(formatFirestoreInterruptionReason(raw)).toBe(
      'Missing or insufficient permissions. (clients/cli_123/projects)'
    );
    expect(formatFirestoreInterruptionReason('Network timeout')).toBe('Network timeout');
  });

  it('detects Firebase sync interruption and recovery transitions accurately', () => {
    const interruptedByOffline = evaluateFirebaseSyncTransition({
      prevFirestoreStatus: 'connected',
      nextFirestoreStatus: 'offline',
      prevSyncState: 'synced',
      nextSyncState: 'interrupted',
      lastIssueId: null,
      currentIssue: null,
    });
    expect(interruptedByOffline.event).toBe('interrupted');

    const interruptedByIssue = evaluateFirebaseSyncTransition({
      prevFirestoreStatus: 'connected',
      nextFirestoreStatus: 'connected',
      prevSyncState: 'synced',
      nextSyncState: 'interrupted',
      lastIssueId: 'old_1',
      currentIssue: { id: 'err_2', message: 'Failed to get document because the client is offline.', at: 10 },
    });
    expect(interruptedByIssue.event).toBe('interrupted');
    expect(interruptedByIssue.handledIssueId).toBe('err_2');
    expect(interruptedByIssue.reason).toContain('offline');

    const restored = evaluateFirebaseSyncTransition({
      prevFirestoreStatus: 'offline',
      nextFirestoreStatus: 'connected',
      prevSyncState: 'interrupted',
      nextSyncState: 'synced',
      lastIssueId: 'err_2',
      currentIssue: null,
    });
    expect(restored.event).toBe('restored');

    const toastPayload = buildFirebaseSyncToastPayload({
      lang: 'en',
      kind: 'interrupted',
      reason: interruptedByIssue.reason,
    });
    expect(toastPayload.source).toBe('firebase');
    expect(toastPayload.type).toBe('error');
    expect(toastPayload.title).toBe('Firebase Sync Interrupted');
  });

  it('deduplicates keyed toasts, caps queue length, and removes dismissed notifications', () => {
    const mk = (id: string, key?: string): ToastNotification => ({
      id,
      key,
      title: id,
      message: `msg ${id}`,
      type: 'info',
      source: 'app',
      durationMs: getDefaultToastDuration('info'),
      createdAt: 100,
    });

    let queue: ToastNotification[] = [];
    queue = enqueueToastItem(queue, mk('t1', 'network-status')).next;
    const deduped = enqueueToastItem(queue, mk('t2', 'network-status'));
    expect(deduped.evictedIds).toEqual(['t1']);
    expect(deduped.next.map((i) => i.id)).toEqual(['t2']);

    queue = deduped.next;
    for (let i = 3; i <= 7; i += 1) {
      queue = enqueueToastItem(queue, mk(`t${i}`)).next;
    }
    expect(queue.length).toBe(MAX_VISIBLE_TOASTS);
    expect(queue[0].id).toBe('t4');

    const afterRemove = removeToastById(queue, 't5');
    expect(afterRemove.map((i) => i.id)).toEqual(['t4', 't6', 't7']);

    expect(getToastSourceLabel('network', 'warning', 'en')).toBe('Network · Offline');
    expect(getToastSourceLabel('firebase', 'success', 'en')).toBe('Firebase Sync · Active');
    expect(getToastSourceLabel('firebase', 'error', 'ar')).toContain('Firebase');
  });
});
