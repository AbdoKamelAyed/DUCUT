import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import {
  compareOptimizationAlgorithms,
  runCuttingOptimization,
} from './src/engines/cuttingOptimization.ts';
import {
  calculateCylindricalTimber,
  calculateIrregularTimber,
  calculateLogVolume,
  calculateRectangularTimber,
} from './src/engines/timberCalculator.ts';
import { buildCatalogPriceMap, calculateProjectCost } from './src/engines/costing.ts';
import {
  SEED_INDUSTRIAL_PANELS,
  SEED_PLYWOOD,
  SEED_TIMBER_SPECIES,
} from './src/data/seedData.ts';
import type {
  CutListPart,
  IndustrialPanel,
  LengthUnit,
  OptimizationInput,
  PlywoodProduct,
  ProjectRecord,
  TimberSpecies,
} from './src/types/domain.ts';

dotenv.config();

const ROOT_DIR = import.meta.dirname || process.cwd();
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const SNAPSHOTS_DIR = path.resolve(
  process.env.TIMIS_DATA_DIR || path.join(ROOT_DIR, 'data'),
  'snapshots'
);
const SAFE_SNAPSHOT_RE = /^[a-zA-Z0-9._-]{3,80}\.json$/;
const MAX_SNAPSHOT_LIST = 50;

function isValidLengthUnit(unit: unknown): unit is LengthUnit {
  return unit === 'mm' || unit === 'cm' || unit === 'm' || unit === 'in' || unit === 'ft';
}

export async function createApp(options?: { enableVite?: boolean; snapshotsDir?: string }) {
  const snapshotsRoot = options?.snapshotsDir
    ? path.resolve(options.snapshotsDir)
    : SNAPSHOTS_DIR;

  const resolveSafeFile = (filename: string): string | null => {
    if (!SAFE_SNAPSHOT_RE.test(filename)) return null;
    const resolved = path.resolve(snapshotsRoot, filename);
    if (!resolved.startsWith(snapshotsRoot + path.sep)) return null;
    return resolved;
  };

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Health & Node.js runtime telemetry
  app.get('/api/health', async (_req: Request, res: Response) => {
    let snapshotCount = 0;
    try {
      if (existsSync(snapshotsRoot)) {
        const entries = await fs.readdir(snapshotsRoot);
        snapshotCount = entries.filter((f) => SAFE_SNAPSHOT_RE.test(f)).length;
      }
    } catch {
      snapshotCount = 0;
    }

    let firebaseProjectId: string | null = null;
    try {
      const fbCfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
      if (existsSync(fbCfgPath)) {
        const cfg = JSON.parse(await fs.readFile(fbCfgPath, 'utf8')) as { projectId?: string };
        firebaseProjectId = cfg.projectId || null;
      }
    } catch {
      firebaseProjectId = null;
    }

    res.json({
      status: 'ok',
      service: 'timis-industrial-server',
      runtime: 'nodejs',
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      uptimeSec: Math.round(process.uptime()),
      mode:
        process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start'
          ? 'production'
          : 'development',
      snapshotCount,
      firebaseProjectId,
      timestamp: new Date().toISOString(),
    });
  });

  // Integrated API Discovery & Schema Registry
  app.get('/api/specs', (_req: Request, res: Response) => {
    res.json({
      name: 'TIMIS Integrated Industrial Intelligence API',
      version: '2.0.0',
      endpoints: [
        { method: 'GET', path: '/api/health', summary: 'Node.js runtime & Firebase environment status' },
        { method: 'GET', path: '/api/specs', summary: 'Integrated API schema & endpoint catalog' },
        { method: 'GET', path: '/api/materials', summary: 'Query timber, plywood, and industrial panel specifications' },
        { method: 'POST', path: '/api/clients/validate', summary: 'Validate & normalize client records against Firestore blueprint' },
        { method: 'POST', path: '/api/costing/estimate', summary: 'Server-side sheet, edge-banding & waste cost estimation' },
        { method: 'POST', path: '/api/timber/calculate', summary: 'Rectangular, cylindrical, tapered & log scaling math engine' },
        { method: 'POST', path: '/api/optimize', summary: '2D cutting optimization & multi-algorithm benchmark engine' },
        { method: 'GET', path: '/api/snapshots', summary: 'List confined workspace snapshots on Node.js disk vault' },
        { method: 'POST', path: '/api/snapshots', summary: 'Persist portable JSON workspace snapshot to server vault' },
      ],
    });
  });

  // Integrated Material Intelligence Query API
  app.get('/api/materials', (req: Request, res: Response) => {
    const category = String(req.query.category || 'all').toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();

    const matches = (text: string) => !q || text.toLowerCase().includes(q);
    const timber =
      category === 'all' || category === 'timber'
        ? SEED_TIMBER_SPECIES.filter((t: TimberSpecies) => matches(`${t.commonName} ${t.scientificName} ${t.originCountry}`))
        : [];
    const plywood =
      category === 'all' || category === 'plywood'
        ? SEED_PLYWOOD.filter((p: PlywoodProduct) => matches(`${p.productName} ${p.productCode} ${p.manufacturer}`))
        : [];
    const panels =
      category === 'all' || category === 'panels'
        ? SEED_INDUSTRIAL_PANELS.filter((p: IndustrialPanel) => matches(`${p.productName} ${p.materialCode} ${p.category}`))
        : [];

    res.json({
      category,
      query: q,
      counts: { timber: timber.length, plywood: plywood.length, panels: panels.length },
      timber,
      plywood,
      panels,
    });
  });

  // Integrated Client Onboarding Validation API (mirrors firebase-blueprint.json)
  app.post('/api/clients/validate', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ valid: false, error: 'Payload must be a JSON object.' });
      return;
    }
    const clientCode = String(body.clientCode || '').trim().toUpperCase().slice(0, 32);
    const companyName = String(body.companyName || '').trim().slice(0, 120);
    const contactName = String(body.contactName || '').trim().slice(0, 100);
    const email = String(body.email || '').trim().slice(0, 160);
    const creditTier = String(body.creditTier || 'standard');
    const status = String(body.status || 'active');

    const issues: string[] = [];
    if (!/^[A-Z0-9-]{2,32}$/.test(clientCode)) {
      issues.push('clientCode must be 2-32 uppercase alphanumeric/hyphen characters.');
    }
    if (companyName.length < 2) issues.push('companyName must be at least 2 characters.');
    if (contactName.length < 2) issues.push('contactName must be at least 2 characters.');
    if (email.length < 3 || !email.includes('@')) issues.push('email must be valid.');
    if (!['standard', 'preferred', 'enterprise'].includes(creditTier)) {
      issues.push('creditTier must be standard, preferred, or enterprise.');
    }
    if (!['active', 'on-hold', 'archived'].includes(status)) {
      issues.push('status must be active, on-hold, or archived.');
    }

    if (issues.length > 0) {
      res.status(400).json({ valid: false, issues });
      return;
    }

    res.json({
      valid: true,
      normalized: {
        clientCode,
        companyName,
        contactName,
        email,
        creditTier,
        status,
      },
    });
  });

  // Integrated Production Costing Estimate API
  app.post('/api/costing/estimate', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        project?: ProjectRecord;
        parts?: CutListPart[];
        pricingModel?: 'per-sheet' | 'per-area' | 'per-volume';
      };
      if (!body?.project || !Array.isArray(body.parts)) {
        res.status(400).json({ error: 'Both project and parts array are required.' });
        return;
      }
      const catalogMap = buildCatalogPriceMap(SEED_PLYWOOD, SEED_INDUSTRIAL_PANELS);
      const pricingModel =
        body.pricingModel === 'per-area' || body.pricingModel === 'per-volume'
          ? body.pricingModel
          : 'per-sheet';
      const estimate = calculateProjectCost({
        project: body.project,
        parts: body.parts,
        catalogMap,
        pricingModel,
      });
      res.json({ estimate, computedOn: 'nodejs' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Costing calculation failed.',
      });
    }
  });

  // Server-side Timber & Log Engineering Calculation API
  app.post('/api/timber/calculate', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Request body must be a JSON object.' });
        return;
      }

      const mode = body.mode;
      const densityKgM3 =
        body.densityKgM3 === null || body.densityKgM3 === undefined
          ? null
          : Number(body.densityKgM3);

      if (mode === 'rectangular') {
        if (!isValidLengthUnit(body.lengthUnit) || !isValidLengthUnit(body.crossSectionUnit)) {
          res.status(400).json({ error: 'Invalid lengthUnit or crossSectionUnit.' });
          return;
        }
        const result = calculateRectangularTimber({
          length: Number(body.length),
          width: Number(body.width),
          height: Number(body.height),
          quantity: Number(body.quantity ?? 1),
          lengthUnit: body.lengthUnit,
          crossSectionUnit: body.crossSectionUnit,
          densityKgM3,
        });
        res.json(result);
        return;
      }

      if (mode === 'cylindrical') {
        const diameterUnit = body.diameterUnit ?? body.crossSectionUnit;
        if (!isValidLengthUnit(body.lengthUnit) || !isValidLengthUnit(diameterUnit)) {
          res.status(400).json({ error: 'Invalid lengthUnit or diameterUnit.' });
          return;
        }
        const result = calculateCylindricalTimber({
          diameter: Number(body.diameter),
          length: Number(body.length),
          quantity: Number(body.quantity ?? 1),
          lengthUnit: body.lengthUnit,
          diameterUnit,
          densityKgM3,
        });
        res.json(result);
        return;
      }

      if (mode === 'irregular') {
        const stationUnit = body.stationUnit ?? body.lengthUnit;
        const diameterUnit = body.diameterUnit ?? body.crossSectionUnit;
        if (!isValidLengthUnit(stationUnit) || !isValidLengthUnit(diameterUnit)) {
          res.status(400).json({ error: 'Invalid stationUnit or diameterUnit.' });
          return;
        }
        if (!Array.isArray(body.stations) || body.stations.length < 2) {
          res.status(400).json({ error: 'Provide at least 2 cross-sectional stations.' });
          return;
        }
        const stations = body.stations.map((s) => {
          const item = s as { position?: unknown; diameter?: unknown };
          return {
            position: Number(item?.position),
            diameter: Number(item?.diameter),
          };
        });
        const result = calculateIrregularTimber({
          stations,
          stationUnit,
          diameterUnit,
          quantity: Number(body.quantity ?? 1),
          densityKgM3,
        });
        res.json(result);
        return;
      }

      if (mode === 'log') {
        const method = body.method;
        if (
          method !== 'smalian' &&
          method !== 'huber' &&
          method !== 'newton' &&
          method !== 'hoppus'
        ) {
          res.status(400).json({ error: 'Invalid log scaling method.' });
          return;
        }
        if (!isValidLengthUnit(body.lengthUnit) || !isValidLengthUnit(body.diameterUnit)) {
          res.status(400).json({ error: 'Invalid lengthUnit or diameterUnit.' });
          return;
        }
        const result = calculateLogVolume({
          method,
          length: Number(body.length),
          lengthUnit: body.lengthUnit,
          diameterUnit: body.diameterUnit,
          smallEndDiameter:
            body.smallEndDiameter !== undefined ? Number(body.smallEndDiameter) : undefined,
          midDiameter: body.midDiameter !== undefined ? Number(body.midDiameter) : undefined,
          largeEndDiameter:
            body.largeEndDiameter !== undefined ? Number(body.largeEndDiameter) : undefined,
          quantity: Number(body.quantity ?? 1),
          densityKgM3,
        });
        res.json(result);
        return;
      }

      res.status(400).json({ error: 'Unsupported timber calculation mode.' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Timber calculation validation failed.',
      });
    }
  });

  // Server-side 2D Cutting Optimization & Algorithm Benchmark API
  app.post('/api/optimize', (req: Request, res: Response) => {
    try {
      const payload = req.body as { input?: OptimizationInput; benchmark?: boolean };
      const input = payload?.input;
      if (!input || typeof input !== 'object') {
        res.status(400).json({ error: 'Missing optimization input payload.' });
        return;
      }
      if (!Array.isArray(input.parts) || input.parts.length === 0) {
        res.status(400).json({ error: 'Cut list parts array must not be empty.' });
        return;
      }
      if (
        !Number.isFinite(input.sheetWidthMm) ||
        input.sheetWidthMm <= 0 ||
        !Number.isFinite(input.sheetLengthMm) ||
        input.sheetLengthMm <= 0
      ) {
        res.status(400).json({ error: 'Sheet dimensions must be positive numbers.' });
        return;
      }

      const result = runCuttingOptimization(input);
      const comparison = payload.benchmark ? compareOptimizationAlgorithms(input) : undefined;
      res.json({ result, comparison, computedOn: 'nodejs' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Optimization request failed.',
      });
    }
  });

  // Node.js Local Shop-Floor Snapshot Vault (List / Save / Load / Delete)
  app.get('/api/snapshots', async (_req: Request, res: Response) => {
    try {
      await fs.mkdir(snapshotsRoot, { recursive: true });
      const files = (await fs.readdir(snapshotsRoot))
        .filter((f) => SAFE_SNAPSHOT_RE.test(f))
        .sort()
        .reverse()
        .slice(0, MAX_SNAPSHOT_LIST);

      const snapshots = await Promise.all(
        files.map(async (filename) => {
          const full = resolveSafeFile(filename);
          if (!full) return null;
          const stat = await fs.stat(full);
          let exportedAt = stat.mtime.toISOString();
          let recordCount = 0;
          try {
            const parsed = JSON.parse(await fs.readFile(full, 'utf8')) as {
              exportedAt?: string;
              stores?: Record<string, unknown[]>;
            };
            if (typeof parsed.exportedAt === 'string') {
              exportedAt = parsed.exportedAt;
            }
            if (parsed.stores && typeof parsed.stores === 'object') {
              recordCount = Object.values(parsed.stores).reduce(
                (acc, list) => acc + (Array.isArray(list) ? list.length : 0),
                0
              );
            }
          } catch {
            // Keep file metadata even if summary parse fails
          }
          return {
            filename,
            sizeBytes: stat.size,
            exportedAt,
            recordCount,
          };
        })
      );

      res.json({ snapshots: snapshots.filter(Boolean) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list snapshots.',
      });
    }
  });

  app.post('/api/snapshots', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        filename?: string;
        bundle?: { version?: number; exportedAt?: string; stores?: Record<string, unknown[]> };
      };
      if (!body?.bundle || typeof body.bundle !== 'object' || !body.bundle.stores) {
        res.status(400).json({ error: 'Invalid backup bundle payload.' });
        return;
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const rawName = (body.filename || `timis-snapshot-${stamp}.json`).trim();
      const normalizedName = rawName.endsWith('.json') ? rawName : `${rawName}.json`;
      const targetPath = resolveSafeFile(normalizedName);
      if (!targetPath) {
        res.status(400).json({
          error: 'Filename must use alphanumeric, dot, dash, or underscore characters ending in .json.',
        });
        return;
      }

      await fs.mkdir(snapshotsRoot, { recursive: true });
      const serialized = JSON.stringify(body.bundle, null, 2);
      await fs.writeFile(targetPath, serialized, 'utf8');

      res.status(201).json({
        filename: normalizedName,
        sizeBytes: Buffer.byteLength(serialized, 'utf8'),
        savedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save server snapshot.',
      });
    }
  });

  app.get('/api/snapshots/:name', async (req: Request, res: Response) => {
    try {
      const rawName = String(req.params.name || '');
      const targetPath = resolveSafeFile(rawName);
      if (!targetPath || !existsSync(targetPath)) {
        res.status(404).json({ error: 'Snapshot not found.' });
        return;
      }
      const raw = await fs.readFile(targetPath, 'utf8');
      res.json(JSON.parse(raw));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read snapshot.',
      });
    }
  });

  app.delete('/api/snapshots/:name', async (req: Request, res: Response) => {
    try {
      const rawName = String(req.params.name || '');
      const targetPath = resolveSafeFile(rawName);
      if (!targetPath || !existsSync(targetPath)) {
        res.status(404).json({ error: 'Snapshot not found.' });
        return;
      }
      await fs.unlink(targetPath);
      res.json({ deleted: rawName });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete snapshot.',
      });
    }
  });

  const shouldUseVite =
    options?.enableVite ??
    (process.env.NODE_ENV !== 'production' && process.env.npm_lifecycle_event !== 'start');

  if (shouldUseVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR, { maxAge: '1h', index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return app;
}

const isMain =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href &&
  process.env.TIMIS_NO_LISTEN !== '1';

if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  createApp()
    .then((app) => {
      app.listen(port, host, () => {
        console.log(`TIMIS Node.js server listening on http://${host}:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start TIMIS Node.js server:', err);
      process.exit(1);
    });
}
