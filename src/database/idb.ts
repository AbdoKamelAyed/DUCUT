import {
  SEED_CUT_LIST_PARTS,
  SEED_INDUSTRIAL_PANELS,
  SEED_LAYERED_TEMPLATES,
  SEED_OFFCUTS,
  SEED_PLYWOOD,
  SEED_PROJECT_VERSIONS,
  SEED_PROJECTS,
  SEED_SETTINGS,
  SEED_SHEET_INVENTORY,
  SEED_SUPPLIERS,
  SEED_TIMBER_SPECIES,
} from '../data/seedData';

export const DB_NAME = 'TIMIS_INDUSTRIAL_DB';
export const DB_VERSION = 2;

export const STORE_NAMES = [
  'projects',
  'timber_species',
  'plywood',
  'industrial_panels',
  'materials',
  'layered_materials',
  'sheet_inventory',
  'parts',
  'cut_lists',
  'cutting_layouts',
  'offcuts',
  'suppliers',
  'cost_records',
  'settings',
  'project_versions',
  'sync_history',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

export function resetDbConnectionForTests(): void {
  dbPromise = null;
}

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;
      const oldVersion = event.oldVersion;

      // Version 1 & 2 schema migration: ensure all structured stores and indexes exist
      for (const storeName of STORE_NAMES) {
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, { keyPath: 'id' });
          if (storeName === 'parts' || storeName === 'cutting_layouts' || storeName === 'project_versions' || storeName === 'cost_records') {
            store.createIndex('by_projectId', 'projectId', { unique: false });
          }
          if (storeName === 'offcuts' || storeName === 'sheet_inventory') {
            store.createIndex('by_materialId', 'materialId', { unique: false });
            store.createIndex('by_status', 'status', { unique: false });
          }
          if (storeName === 'timber_species') {
            store.createIndex('by_classification', 'classification', { unique: false });
          }
        }
      }

      if (oldVersion > 0 && oldVersion < 2) {
        // Migration hook for future schema upgrades
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

export async function getAllRecords<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error ?? new Error(`Failed reading from ${storeName}`));
  });
}

export async function getRecordById<T>(storeName: StoreName, id: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error ?? new Error(`Failed fetching ${id} from ${storeName}`));
  });
}

export async function putRecord<T extends { id: string }>(
  storeName: StoreName,
  record: T
): Promise<T> {
  if (!record || typeof record.id !== 'string' || !record.id.trim()) {
    throw new Error(`Invalid record for store "${storeName}": missing string id.`);
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error ?? new Error(`Transaction failed in ${storeName}`));
    tx.objectStore(storeName).put(record);
  });
}

export async function putManyRecords<T extends { id: string }>(
  storeName: StoreName,
  records: T[]
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Batch write failed in ${storeName}`));
    const store = tx.objectStore(storeName);
    for (const rec of records) {
      if (!rec.id) throw new Error(`Missing id in batch write for ${storeName}`);
      store.put(rec);
    }
  });
}

export async function deleteRecord(storeName: StoreName, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Delete failed in ${storeName}`));
    tx.objectStore(storeName).delete(id);
  });
}

export async function clearStore(storeName: StoreName): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Clear failed in ${storeName}`));
    tx.objectStore(storeName).clear();
  });
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingSettings = await getAllRecords( 'settings');
  const existingTimber = await getAllRecords('timber_species');
  if (existingSettings.length > 0 && existingTimber.length > 0) {
    return;
  }

  if (existingSettings.length === 0) {
    await putRecord('settings', SEED_SETTINGS);
  }
  if (existingTimber.length === 0) {
    await putManyRecords('timber_species', SEED_TIMBER_SPECIES);
  }
  if ((await getAllRecords('plywood')).length === 0) {
    await putManyRecords('plywood', SEED_PLYWOOD);
  }
  if ((await getAllRecords('industrial_panels')).length === 0) {
    await putManyRecords('industrial_panels', SEED_INDUSTRIAL_PANELS);
  }
  if ((await getAllRecords('layered_materials')).length === 0) {
    await putManyRecords('layered_materials', SEED_LAYERED_TEMPLATES);
  }
  if ((await getAllRecords('sheet_inventory')).length === 0) {
    await putManyRecords('sheet_inventory', SEED_SHEET_INVENTORY);
  }
  if ((await getAllRecords('offcuts')).length === 0) {
    await putManyRecords('offcuts', SEED_OFFCUTS);
  }
  if ((await getAllRecords('suppliers')).length === 0) {
    await putManyRecords('suppliers', SEED_SUPPLIERS);
  }
  if ((await getAllRecords('projects')).length === 0) {
    await putManyRecords('projects', SEED_PROJECTS);
  }
  if ((await getAllRecords('parts')).length === 0) {
    await putManyRecords('parts', SEED_CUT_LIST_PARTS);
  }
  if ((await getAllRecords('project_versions')).length === 0) {
    await putManyRecords('project_versions', SEED_PROJECT_VERSIONS);
  }
}

export interface DatabaseBackupBundle {
  schemaVersion: number;
  exportedAt: string;
  app: 'TIMIS';
  stores: Partial<Record<StoreName, unknown[]>>;
}

export async function exportFullBackup(): Promise<DatabaseBackupBundle> {
  const stores: Partial<Record<StoreName, unknown[]>> = {};
  for (const name of STORE_NAMES) {
    stores[name] = await getAllRecords(name);
  }
  return {
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'TIMIS',
    stores,
  };
}

export async function importFullBackup(bundle: DatabaseBackupBundle): Promise<{
  restoredStores: number;
  restoredRecords: number;
}> {
  if (!bundle || bundle.app !== 'TIMIS' || typeof bundle.stores !== 'object') {
    throw new Error('Invalid TIMIS backup JSON structure.');
  }

  let restoredStores = 0;
  let restoredRecords = 0;

  for (const name of STORE_NAMES) {
    const records = bundle.stores[name];
    if (!Array.isArray(records)) continue;
    await clearStore(name);
    const valid = records.filter(
      (r): r is { id: string } =>
        Boolean(r) && typeof r === 'object' && typeof (r as { id?: unknown }).id === 'string'
    );
    if (valid.length > 0) {
      await putManyRecords(name, valid);
      restoredRecords += valid.length;
    }
    restoredStores++;
  }

  return { restoredStores, restoredRecords };
}

export interface IntegrityCheckReport {
  healthy: boolean;
  storeCounts: Record<StoreName, number>;
  orphanedPartIds: string[];
  issues: string[];
}

export async function runDatabaseIntegrityCheck(): Promise<IntegrityCheckReport> {
  const storeCounts = {} as Record<StoreName, number>;
  for (const name of STORE_NAMES) {
    const items = await getAllRecords(name);
    storeCounts[name] = items.length;
  }

  const projects = await getAllRecords<{ id: string }>('projects');
  const projectIdSet = new Set(projects.map((p) => p.id));
  const parts = await getAllRecords<{ id: string; projectId: string }>('parts');
  const orphanedPartIds = parts
    .filter((pt) => !projectIdSet.has(pt.projectId))
    .map((pt) => pt.id);

  const issues: string[] = [];
  if (orphanedPartIds.length > 0) {
    issues.push(`${orphanedPartIds.length} part(s) reference missing project IDs.`);
  }
  if (storeCounts.settings === 0) {
    issues.push('Application settings record is missing.');
  }

  return {
    healthy: issues.length === 0,
    storeCounts,
    orphanedPartIds,
    issues,
  };
}
