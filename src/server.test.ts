import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createApp } from '../server.ts';
import { SEED_CUT_LIST_PARTS } from './data/seedData';

describe('Node.js Express Backend API (/api/*)', () => {
  let server: Server;
  let baseUrl: string;
  let tempDataDir: string;

  beforeAll(async () => {
    tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'timis-server-test-'));
    const app = await createApp({ enableVite: false, snapshotsDir: tempDataDir });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tempDataDir, { recursive: true, force: true });
  });

  it('returns live Node.js runtime health metadata', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string; runtime: string; nodeVersion: string };
    expect(json.status).toBe('ok');
    expect(json.runtime).toBe('nodejs');
    expect(json.nodeVersion.startsWith('v')).toBe(true);
  });

  it('computes timber volumes and rejects invalid dimensions', async () => {
    const okRes = await fetch(`${baseUrl}/api/timber/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'rectangular',
        length: 3,
        width: 150,
        height: 50,
        quantity: 4,
        lengthUnit: 'm',
        crossSectionUnit: 'mm',
        densityKgM3: 640,
      }),
    });
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { totalVolumeM3: number; estimatedWeightKg: number };
    expect(okJson.totalVolumeM3).toBeCloseTo(0.09, 6);
    expect(okJson.estimatedWeightKg).toBeCloseTo(57.6, 4);

    const badRes = await fetch(`${baseUrl}/api/timber/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'rectangular',
        length: -2,
        width: 150,
        height: 50,
        quantity: 1,
        lengthUnit: 'm',
        crossSectionUnit: 'mm',
      }),
    });
    expect(badRes.status).toBe(400);
  });

  it('executes 2D cutting optimization & strategy benchmark on Node.js', async () => {
    const res = await fetch(`${baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        benchmark: true,
        input: {
          projectId: 'prj_exec_kitchen',
          algorithm: 'maxrects-bssf',
          sheetWidthMm: 1220,
          sheetLengthMm: 2440,
          kerfMm: 3.2,
          margins: { top: 10, right: 10, bottom: 10, left: 10 },
          allowRotation: true,
          respectGrain: true,
          useOffcutsFirst: false,
          minOffcutWidthMm: 150,
          minOffcutLengthMm: 300,
          defectZones: [],
          parts: SEED_CUT_LIST_PARTS.filter((p) => p.projectId === 'prj_exec_kitchen'),
          availableOffcuts: [],
        },
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      computedOn: string;
      result: { sheetsRequired: number; efficiencyPct: number };
      comparison: Record<string, unknown>;
    };
    expect(json.computedOn).toBe('nodejs');
    expect(json.result.sheetsRequired).toBeGreaterThan(0);
    expect(json.result.efficiencyPct).toBeGreaterThan(0);
    expect(Object.keys(json.comparison).length).toBe(4);
  });

  it('saves, lists, reads, deletes snapshots and blocks path traversal', async () => {
    const saveRes = await fetch(`${baseUrl}/api/snapshots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'test-snap-01.json',
        bundle: {
          version: 2,
          exportedAt: '2026-12-02T12:00:00.000Z',
          stores: { projects: [{ id: 'p1' }] },
        },
      }),
    });
    expect(saveRes.status).toBe(201);

    const badSave = await fetch(`${baseUrl}/api/snapshots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: '../../escape.json',
        bundle: { version: 2, exportedAt: '2026-12-02T12:00:00.000Z', stores: {} },
      }),
    });
    expect(badSave.status).toBe(400);

    const listRes = await fetch(`${baseUrl}/api/snapshots`);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { snapshots: { filename: string }[] };
    expect(listJson.snapshots.some((s) => s.filename === 'test-snap-01.json')).toBe(true);

    const readRes = await fetch(`${baseUrl}/api/snapshots/test-snap-01.json`);
    expect(readRes.status).toBe(200);

    const delRes = await fetch(`${baseUrl}/api/snapshots/test-snap-01.json`, { method: 'DELETE' });
    expect(delRes.status).toBe(200);
  });

  it('serves integrated /api/specs, /api/materials, /api/clients/validate, and /api/costing/estimate APIs', async () => {
    const specsRes = await fetch(`${baseUrl}/api/specs`);
    expect(specsRes.status).toBe(200);
    const specsJson = (await specsRes.json()) as { endpoints: { path: string }[] };
    expect(specsJson.endpoints.some((e) => e.path === '/api/clients/validate')).toBe(true);

    const matRes = await fetch(`${baseUrl}/api/materials?category=timber&q=oak`);
    expect(matRes.status).toBe(200);
    const matJson = (await matRes.json()) as { counts: { timber: number } };
    expect(matJson.counts.timber).toBeGreaterThanOrEqual(1);

    const okClient = await fetch(`${baseUrl}/api/clients/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientCode: 'cli-901',
        companyName: 'Cedar Craft Joinery',
        contactName: 'Nadia Haddad',
        email: 'nadia@cedarcraft.example',
        creditTier: 'preferred',
        status: 'active',
      }),
    });
    expect(okClient.status).toBe(200);
    const okJson = (await okClient.json()) as { valid: boolean; normalized: { clientCode: string } };
    expect(okJson.valid).toBe(true);
    expect(okJson.normalized.clientCode).toBe('CLI-901');

    const badClient = await fetch(`${baseUrl}/api/clients/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientCode: 'bad!@#', companyName: 'A', email: 'invalid' }),
    });
    expect(badClient.status).toBe(400);
  });
});
