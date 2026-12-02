import type { DatabaseBackupBundle } from '../database/idb';
import type {
  CostRecord,
  CutListPart,
  OptimizationAlgorithm,
  OptimizationInput,
  OptimizationResult,
  ProjectRecord,
} from '../types/domain';

export interface NodeServerHealth {
  status: string;
  service: string;
  runtime: string;
  nodeVersion: string;
  platform: string;
  arch: string;
  uptimeSec: number;
  mode: 'development' | 'production';
  snapshotCount: number;
  firebaseProjectId?: string | null;
  timestamp: string;
}

export interface NodeSnapshotMeta {
  filename: string;
  sizeBytes: number;
  exportedAt: string;
  recordCount: number;
}

export interface ApiEndpointSpec {
  method: string;
  path: string;
  summary: string;
}

export async function fetchNodeServerHealth(): Promise<NodeServerHealth | null> {
  try {
    const res = await fetch('/api/health', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return (await res.json()) as NodeServerHealth;
  } catch {
    return null;
  }
}

export async function fetchApiSpecs(): Promise<{
  name: string;
  version: string;
  endpoints: ApiEndpointSpec[];
} | null> {
  try {
    const res = await fetch('/api/specs');
    if (!res.ok) return null;
    return (await res.json()) as {
      name: string;
      version: string;
      endpoints: ApiEndpointSpec[];
    };
  } catch {
    return null;
  }
}

export async function queryIntegratedMaterials(category: string, q: string): Promise<unknown> {
  const params = new URLSearchParams({ category, q });
  const res = await fetch(`/api/materials?${params.toString()}`);
  if (!res.ok) throw new Error(`Materials query failed (${res.status}).`);
  return res.json();
}

export async function validateClientViaApi(payload: Record<string, unknown>): Promise<unknown> {
  const res = await fetch('/api/clients/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      Array.isArray((data as { issues?: string[] }).issues)
        ? (data as { issues: string[] }).issues.join(' ')
        : (data as { error?: string }).error || `Validation failed (${res.status})`
    );
  }
  return data;
}

export async function estimateCostViaApi(params: {
  project: ProjectRecord;
  parts: CutListPart[];
  pricingModel: 'per-sheet' | 'per-area' | 'per-volume';
}): Promise<{ estimate: CostRecord; computedOn: string }> {
  const res = await fetch('/api/costing/estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`Costing API failed (${res.status}).`);
  }
  return (await res.json()) as { estimate: CostRecord; computedOn: string };
}

export async function listNodeSnapshots(): Promise<NodeSnapshotMeta[]> {
  const res = await fetch('/api/snapshots');
  if (!res.ok) throw new Error(`Failed to list server snapshots (${res.status}).`);
  const json = (await res.json()) as { snapshots?: NodeSnapshotMeta[] };
  return json.snapshots || [];
}

export async function saveNodeSnapshot(
  bundle: DatabaseBackupBundle,
  filename?: string
): Promise<{ filename: string; sizeBytes: number; savedAt: string }> {
  const res = await fetch('/api/snapshots', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, bundle }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Failed to save snapshot (${res.status}).`);
  }
  return (await res.json()) as { filename: string; sizeBytes: number; savedAt: string };
}

export async function loadNodeSnapshot(filename: string): Promise<DatabaseBackupBundle> {
  const res = await fetch(`/api/snapshots/${encodeURIComponent(filename)}`);
  if (!res.ok) {
    throw new Error(`Failed to load snapshot (${res.status}).`);
  }
  return (await res.json()) as DatabaseBackupBundle;
}

export async function deleteNodeSnapshot(filename: string): Promise<void> {
  const res = await fetch(`/api/snapshots/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`Failed to delete snapshot (${res.status}).`);
  }
}

export async function runServerOptimizationBenchmark(
  input: OptimizationInput
): Promise<{
  result: OptimizationResult;
  comparison?: Record<OptimizationAlgorithm, OptimizationResult>;
  computedOn: string;
}> {
  const res = await fetch('/api/optimize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input, benchmark: true }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Server optimization failed (${res.status}).`);
  }
  return (await res.json()) as {
    result: OptimizationResult;
    comparison?: Record<OptimizationAlgorithm, OptimizationResult>;
    computedOn: string;
  };
}
