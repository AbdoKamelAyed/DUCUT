import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteRecord,
  exportFullBackup,
  getAllRecords,
  importFullBackup,
  putRecord,
  resetDbConnectionForTests,
  runDatabaseIntegrityCheck,
  seedDatabaseIfEmpty,
} from './idb';
import { inspectRemoteBackup } from '../services/githubSync';
import type { TimberSpecies } from '../types/domain';

describe('IndexedDB Persistence & GitHub Sync Integration', () => {
  beforeEach(() => {
    resetDbConnectionForTests();
  });

  it('seeds all stores, supports CRUD, exports backup, restores backup, and passes integrity check', async () => {
    await seedDatabaseIfEmpty();
    const initialSpecies = await getAllRecords<TimberSpecies>('timber_species');
    expect(initialSpecies.length).toBeGreaterThanOrEqual(8);

    const custom: TimberSpecies = {
      ...initialSpecies[0],
      id: 'tim_custom_test',
      commonName: 'Test Cedar',
      scientificName: 'Cedrus libani',
    };
    await putRecord('timber_species', custom);

    const afterAdd = await getAllRecords<TimberSpecies>('timber_species');
    expect(afterAdd.some((s) => s.id === 'tim_custom_test')).toBe(true);

    const backup = await exportFullBackup();
    expect(backup.app).toBe('TIMIS');

    await deleteRecord('timber_species', 'tim_custom_test');
    const afterDelete = await getAllRecords<TimberSpecies>('timber_species');
    expect(afterDelete.some((s) => s.id === 'tim_custom_test')).toBe(false);

    const restored = await importFullBackup(backup);
    expect(restored.restoredRecords).toBeGreaterThan(10);

    const afterRestore = await getAllRecords<TimberSpecies>('timber_species');
    expect(afterRestore.some((s) => s.id === 'tim_custom_test')).toBe(true);

    const integrity = await runDatabaseIntegrityCheck();
    expect(integrity.healthy).toBe(true);
    expect(integrity.orphanedPartIds).toHaveLength(0);
  });

  it('detects remote GitHub synchronization conflicts cleanly', async () => {
    const remoteBundle = {
      schemaVersion: 2,
      exportedAt: '2026-12-02T12:00:00.000Z',
      app: 'TIMIS',
      stores: {},
    };
    const encoded = Buffer.from(JSON.stringify(remoteBundle), 'utf8').toString('base64');

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ sha: 'abc123', content: encoded }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const check = await inspectRemoteBackup({
      token: 'test-session-token',
      repoFullName: 'owner/timis-backups',
      branch: 'main',
      path: 'timis-backup.json',
      lastKnownSyncAt: '2026-12-01T12:00:00.000Z',
    });

    expect(check.exists).toBe(true);
    expect(check.hasConflict).toBe(true);
    expect(check.conflictReason).toContain('newer');

    vi.unstubAllGlobals();
  });
});
