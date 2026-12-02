# TIMIS — Timber & Industrial Material Intelligence System

An offline-capable, modular industrial engineering web application built for furniture factories, joinery manufacturers, and woodworking workshops.

## Core Capabilities & Modules

1. **Timber Species Database** (`src/modules/TimberDatabaseModule.tsx`): Reference & certified timber specifications (density ranges, Janka hardness, radial/tangential shrinkage, durability, drying/workability, custom specs, JSON import/export).
2. **Timber & Log Volume Calculator** (`src/engines/timberCalculator.ts`, `src/modules/TimberCalculatorModule.tsx`): Rectangular sawn timber, cylindrical poles, multi-station tapered frustum integration, and Smalian, Huber, Newton, and Hoppus quarter-girth log scaling with explicit unit conversion (`mm`, `cm`, `m`, `in`, `ft`, `m³`, `ft³`).
3. **Plywood & Industrial Panel Databases** (`src/modules/PlywoodDatabaseModule.tsx`, `src/modules/IndustrialPanelsModule.tsx`): Standard & custom sheet dimensions, country/manufacturer filtering, MDF, HDF, OSB, HPL, Compact Laminate, Melamine, Acrylic, Veneered, and custom materials.
4. **Layered Material Configuration** (`src/engines/layeredMaterials.ts`): Multi-layer composite lamination stack builder (face laminate, adhesive lines, core, balancer, backer) with thickness share, mass, and cost/m² analysis.
5. **Sheet Stock & Offcut Inventory** (`src/modules/SheetInventoryModule.tsx`, `src/modules/OffcutsModule.tsx`): Full/partial/remnant/reserved/consumed/damaged sheet tracking, automatic part-to-offcut matching, and status audit history.
6. **Cut List & 4-Edge Banding Engine** (`src/modules/CutListModule.tsx`, `src/engines/edgeBanding.ts`): Manual entry, CSV/XLSX/JSON import, duplicate detection, bulk editing, N/S/E/W independent edge specs, waste allowance, and 100m roll sizing.
7. **2D Cutting Optimization & Interactive Layout Editor** (`src/engines/cuttingOptimization.ts`, `src/workers/optimization.worker.ts`): Runs MaxRects-BSSF, MaxRects-BAF, Guillotine (with stage-wise cut lines), and FFD inside a Web Worker; honors kerf, sheet trim margins, grain lock, rotation, defect zones, and offcut-first reuse. Includes an interactive SVG editor (drag, rotate, zoom, pan, undo/redo, collision prevention, SVG/PNG/PDF/JSON export).
8. **Part Identification (QR & Code-128 Barcode)** (`src/engines/partIdentification.ts`, `src/modules/IdentificationModule.tsx`): Auto/project/material/custom numbering, printable label sheets, QR payload encoding, and scanner/part lookup.
9. **Material Costing & Engineering Reports** (`src/engines/costing.ts`, `src/modules/ReportsModule.tsx`): Per-sheet, per-area, and per-volume costing with explicit missing-price warnings; 11 report views exportable to PDF, Excel `.xlsx`, CSV, and JSON.
10. **Project Versioning & Optional GitHub Sync** (`src/modules/ProjectsModule.tsx`, `src/services/githubSync.ts`): Snapshots, version comparison, restore, and optional GitHub REST API JSON backup/conflict detection.
11. **Internationalization & PWA** (`src/config/i18n.ts`, `vite.config.ts`): English (LTR), Arabic (RTL with `IBM Plex Sans Arabic`), Western & Arabic-Indic numerals, Dark/Light themes, and offline service worker caching.

## Architecture

```text
server.ts         Node.js + Express production & Vite dev server (/api/health, /api/optimize, /api/timber/calculate, /api/snapshots)
Dockerfile        Multi-stage Node 22 Alpine container image for production Node.js hosting
src/
  app/            Central AppContext state & IndexedDB hydration
  components/     ErrorBoundary, PWAInstallButton, OfflineBanner
  config/         i18n dictionary, RTL helpers, numeral formatting
  data/           Authenticated seed datasets
  database/       IndexedDB schema (v2, 16 object stores), backup/restore, integrity check
  engines/        Pure unit-tested engineering logic shared across browser, Web Worker, and Node.js
  layouts/        Responsive RTL/LTR workspace shell
  modules/        Lazy-loaded module workspaces (including Action Deployment & Node.js Center)
  services/       PDF/XLSX/CSV/SVG/PNG exporters, Node.js API client, & GitHub Actions/Sync client
  types/          Strict TypeScript domain models
  workers/        Web Worker for non-blocking 2D optimization
```

## Development in GitHub Codespaces & Node.js

1. Open the repository in **GitHub Codespaces** (uses `.devcontainer/devcontainer.json` with Node 22 and port `3000` forwarded).
2. Install dependencies: `npm install`
3. Start full-stack Node.js + Vite server: `npm run dev`
4. Run TypeScript check: `npm run lint`
5. Run automated tests (engines, IndexedDB, and Node.js Express APIs): `npm test`
6. Build & start Node.js production server: `npm run build && npm start`

## Automated Testing

Vitest (`vitest.config.ts`) runs unit, integration, edge-case, invalid-input, benchmark, and Node.js HTTP endpoint tests:

```bash
npm test
```

## GitHub Actions Deployment & Docker

Push to `main` (or trigger `workflow_dispatch` from the **Action Deployment & Node.js** module or GitHub UI) runs `.github/workflows/deploy.yml`:
1. Runs `npm run lint`, `npm test`, `npm run build`, and a live `node server.ts` `/api/health` smoke test.
2. Halts deployment if any check fails.
3. Deploys static offline PWA to **GitHub Pages** (`actions/deploy-pages@v4`) with `VITE_BASE_PATH=/<repo-name>/`.
4. Packages a portable **Node.js + Docker server release artifact** (`timis-nodejs-server-bundle`) for containerized or VPS deployment (`docker build -t timis . && docker run -p 3000:3000 timis`).

Enable **Settings -> Pages -> Source: GitHub Actions** in your repository.

## Security Limitations & Architecture Notes

- **Frontend-only GitHub Pages hosting**: TIMIS operates without a backend server. Optional GitHub sync tokens entered in **Settings & GitHub Sync** are held **only in React session memory** and are never written to `localStorage`, `IndexedDB`, URLs, logs, or committed files.
- **Stronger Multi-User Auth**: For organization-wide SSO without personal access tokens, deploy a dedicated OAuth token-exchange proxy service rather than placing OAuth client secrets in frontend code.
- **Not a Transactional Multi-User DB**: GitHub commits are designed for portable snapshot backups, not concurrent transactional shop-floor locking.

## Known Limitations & Validation Roadmap

- **2D Guillotine Cut Ordering**: Guillotine mode generates stage-1/stage-2 guillotine cut lines per bin; multi-stage beam-saw NC/DXF post-processing for specific controller dialects (Homag, Biesse, SCM) is planned for future phases.
- **Camera Barcode Scanning**: The Part Identification lookup supports manual code entry, USB wedge barcode scanners, and pasted/decoded QR JSON payloads; native WebRTC live camera frame decoding can be layered onto the lookup bar as an optional browser-permission enhancement.
- **Timber Engineering Reference Values**: Default species densities and shrinkage figures are industry reference averages (USDA/EN 350/CIRAD); always verify kiln-certified lot moisture content before structural load calculations.
