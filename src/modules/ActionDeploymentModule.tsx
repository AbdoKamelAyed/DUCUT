import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  Play,
  RefreshCw,
  Rocket,
  Server,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import type { OffcutItem } from '../types/domain';
import {
  getPagesDeploymentInfo,
  listRepoWorkflows,
  listUserRepos,
  listWorkflowRuns,
  triggerActionDeploy,
  verifyGitHubSession,
  type GitHubPagesSummary,
  type GitHubRepoSummary,
  type GitHubUserSummary,
  type GitHubWorkflowRunSummary,
  type GitHubWorkflowSummary,
} from '../services/githubSync';
import {
  deleteNodeSnapshot,
  fetchNodeServerHealth,
  listNodeSnapshots,
  loadNodeSnapshot,
  runServerOptimizationBenchmark,
  saveNodeSnapshot,
  type NodeServerHealth,
  type NodeSnapshotMeta,
} from '../services/nodeApi';

function isSafeHttpsUrl(raw?: string | null): raw is string {
  return typeof raw === 'string' && raw.startsWith('https://');
}

export const ActionDeploymentModule: React.FC = () => {
  const {
    activeProjectId,
    projects,
    parts,
    offcuts,
    settings,
    updateSettings,
    exportBackup,
    restoreBackup,
    notify,
  } = useApp();

  const activeProject = projects.find((p) => p.id === activeProjectId);
  const projectParts = parts.filter((p) => p.projectId === activeProjectId);

  const [health, setHealth] = useState<NodeServerHealth | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [snapshots, setSnapshots] = useState<NodeSnapshotMeta[]>([]);
  const [busyServer, setBusyServer] = useState(false);
  const [serverBenchmark, setServerBenchmark] = useState<{
    computedOn: string;
    bestAlgo: string;
    efficiencyPct: number;
    sheetsRequired: number;
    executionTimeMs: number;
  } | null>(null);

  // Ephemeral GitHub session token ONLY in React state (never persisted)
  const [ghToken, setGhToken] = useState('');
  const [ghUser, setGhUser] = useState<GitHubUserSummary | null>(null);
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [selectedRepo, setSelectedRepo] = useState(settings.githubRepo || '');
  const [branch, setBranch] = useState(settings.githubBranch || 'main');
  const [targetMode, setTargetMode] = useState<'all' | 'github-pages' | 'node-bundle'>('all');
  const [workflows, setWorkflows] = useState<GitHubWorkflowSummary[]>([]);
  const [selectedWorkflow, setSelectedWorkflow] = useState('deploy.yml');
  const [runs, setRuns] = useState<GitHubWorkflowRunSummary[]>([]);
  const [pagesInfo, setPagesInfo] = useState<GitHubPagesSummary | null>(null);
  const [busyGh, setBusyGh] = useState(false);
  const [confirmDispatch, setConfirmDispatch] = useState(false);

  const refreshServerState = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const h = await fetchNodeServerHealth();
      setHealth(h);
      if (h) {
        const list = await listNodeSnapshots();
        setSnapshots(list);
      } else {
        setSnapshots([]);
      }
    } catch {
      setSnapshots([]);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void refreshServerState();
  }, [refreshServerState]);

  const handleSaveServerSnapshot = async () => {
    setBusyServer(true);
    try {
      const bundle = await exportBackup();
      const res = await saveNodeSnapshot(bundle);
      notify(`Saved server snapshot ${res.filename} (${Math.round(res.sizeBytes / 1024)} KB).`, 'success');
      await refreshServerState();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save snapshot.', 'error');
    } finally {
      setBusyServer(false);
    }
  };

  const handleRestoreServerSnapshot = async (filename: string) => {
    setBusyServer(true);
    try {
      const bundle = await loadNodeSnapshot(filename);
      const stats = await restoreBackup(bundle);
      notify(`Restored ${stats.restoredRecords} records from ${filename}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to restore server snapshot.', 'error');
    } finally {
      setBusyServer(false);
    }
  };

  const handleDeleteServerSnapshot = async (filename: string) => {
    setBusyServer(true);
    try {
      await deleteNodeSnapshot(filename);
      notify(`Deleted snapshot ${filename}.`, 'info');
      await refreshServerState();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusyServer(false);
    }
  };

  const handleRunServerBenchmark = async () => {
    if (projectParts.length === 0) {
      notify('Active project has no cut list parts to benchmark.', 'error');
      return;
    }
    setBusyServer(true);
    try {
      const availableOffcuts: OffcutItem[] = offcuts.filter((o) => o.status === 'available');
      const res = await runServerOptimizationBenchmark({
        projectId: activeProjectId,
        algorithm: 'maxrects-bssf',
        sheetWidthMm: 1220,
        sheetLengthMm: 2440,
        kerfMm: settings.defaultKerfMm || 3.2,
        margins: { top: 10, right: 10, bottom: 10, left: 10 },
        allowRotation: true,
        respectGrain: true,
        useOffcutsFirst: true,
        minOffcutWidthMm: 150,
        minOffcutLengthMm: 300,
        defectZones: [],
        parts: projectParts,
        availableOffcuts,
      });
      const ranked = res.comparison
        ? Object.values(res.comparison).sort(
            (a, b) => a.sheetsRequired - b.sheetsRequired || b.efficiencyPct - a.efficiencyPct
          )
        : [res.result];
      const best = ranked[0] || res.result;
      setServerBenchmark({
        computedOn: res.computedOn,
        bestAlgo: best.algorithm,
        efficiencyPct: best.efficiencyPct,
        sheetsRequired: best.sheetsRequired,
        executionTimeMs: best.executionTimeMs,
      });
      notify(`Node.js engine benchmark completed (${best.algorithm}: ${best.efficiencyPct.toFixed(1)}%).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Node.js optimization failed.', 'error');
    } finally {
      setBusyServer(false);
    }
  };

  const refreshRepoDeploymentState = async (token: string, repo: string) => {
    const [wfList, runList, pages] = await Promise.all([
      listRepoWorkflows(token, repo),
      listWorkflowRuns(token, repo),
      getPagesDeploymentInfo(token, repo),
    ]);
    setWorkflows(wfList);
    setRuns(runList);
    setPagesInfo(pages);
    const deployWf = wfList.find((w) => w.path.endsWith('deploy.yml'));
    if (deployWf) {
      setSelectedWorkflow(String(deployWf.id));
    }
  };

  const handleConnectGitHub = async () => {
    if (!ghToken.trim()) {
      notify('Enter a GitHub token with Actions and Contents permissions.', 'error');
      return;
    }
    setBusyGh(true);
    try {
      const user = await verifyGitHubSession(ghToken);
      const repoList = await listUserRepos(ghToken);
      setGhUser(user);
      setRepos(repoList);
      const targetRepo = selectedRepo || repoList[0]?.full_name || '';
      if (targetRepo) {
        setSelectedRepo(targetRepo);
        const match = repoList.find((r) => r.full_name === targetRepo);
        if (match?.default_branch) setBranch(match.default_branch);
        await refreshRepoDeploymentState(ghToken, targetRepo);
      }
      notify(`Connected GitHub Actions session as @${user.login}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'GitHub connection failed.', 'error');
    } finally {
      setBusyGh(false);
    }
  };

  const handleRefreshRuns = async () => {
    if (!ghToken || !selectedRepo) return;
    setBusyGh(true);
    try {
      await updateSettings({ githubRepo: selectedRepo, githubBranch: branch });
      await refreshRepoDeploymentState(ghToken, selectedRepo);
      notify('Refreshed GitHub Actions workflows and run status.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to refresh workflow runs.', 'error');
    } finally {
      setBusyGh(false);
    }
  };

  const executeDispatch = async () => {
    setConfirmDispatch(false);
    if (!ghToken || !selectedRepo) return;
    setBusyGh(true);
    try {
      await triggerActionDeploy({
        token: ghToken,
        repoFullName: selectedRepo,
        workflowIdOrFile: selectedWorkflow || 'deploy.yml',
        ref: branch || 'main',
        targetMode,
      });
      notify('GitHub Actions deployment triggered. Refreshing runs...', 'success');
      setTimeout(() => {
        void refreshRepoDeploymentState(ghToken, selectedRepo);
      }, 2000);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Deployment dispatch failed.', 'error');
    } finally {
      setBusyGh(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Architecture & Runtime Stack Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-white to-amber-50/70 dark:from-slate-900 dark:to-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center justify-between">
            <span>Node.js Express Backend</span>
            <span className="w-7 h-7 rounded-md bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center">
              <Server className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 text-lg font-bold font-mono">
            {checkingHealth ? 'Probing...' : health ? `Online (${health.nodeVersion})` : 'Static PWA Mode'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {health
              ? `${health.mode} · Uptime ${health.uptimeSec}s · ${health.arch}`
              : 'Serving from static bundle + offline IndexedDB'}
          </div>
        </div>

        <div className="bg-gradient-to-br from-white to-cyan-50/70 dark:from-slate-900 dark:to-cyan-950/30 border border-cyan-200/80 dark:border-cyan-800/50 rounded-xl p-4">
          <div className="text-xs font-medium text-cyan-800 dark:text-cyan-300 flex items-center justify-between">
            <span>Frontend Engineering Stack</span>
            <span className="w-7 h-7 rounded-md bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center">
              <Cpu className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 text-lg font-bold">React 19 + TypeScript</div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tailwind CSS v4 + Web Worker 2D Nesting
          </div>
        </div>

        <div className="bg-gradient-to-br from-white to-emerald-50/70 dark:from-slate-900 dark:to-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
            <span>Node.js Snapshot Vault</span>
            <span className="w-7 h-7 rounded-md bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center">
              <HardDrive className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 text-lg font-bold font-mono">
            {health ? `${snapshots.length} Snapshot(s)` : 'Local IndexedDB'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Confined server JSON backups in data/snapshots/
          </div>
        </div>

        <div className="bg-gradient-to-br from-white to-violet-50/70 dark:from-slate-900 dark:to-violet-950/30 border border-violet-200/80 dark:border-violet-800/50 rounded-xl p-4">
          <div className="text-xs font-medium text-violet-800 dark:text-violet-300 flex items-center justify-between">
            <span>CI/CD Action Targets</span>
            <span className="w-7 h-7 rounded-md bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white flex items-center justify-center">
              <Rocket className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 text-lg font-bold">Pages + Node + Docker</div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            GitHub Actions lint, Vitest, smoke test & deploy
          </div>
        </div>
      </section>

      {/* Node.js Express Runtime & Snapshot Vault */}
      <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Node.js Server Compute & Snapshot Vault</h2>
            <p className="text-xs text-slate-500">
              Run 2D cutting strategy benchmarks directly on the Express Node.js backend and persist workspace snapshots on server storage.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyServer}
              onClick={() => void refreshServerState()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-cyan-300/80 dark:border-cyan-800 bg-cyan-50/70 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-100/80 dark:hover:bg-cyan-900/40"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Check Node.js API
            </button>
            <button
              type="button"
              disabled={!health || busyServer}
              onClick={() => void handleRunServerBenchmark()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300/80 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 disabled:opacity-40"
            >
              <Play className="w-3.5 h-3.5" /> Run Node.js Optimizer
            </button>
            <button
              type="button"
              disabled={!health || busyServer}
              onClick={() => void handleSaveServerSnapshot()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 shadow-xs disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" /> Save Snapshot to Node.js
            </button>
          </div>
        </div>

        {serverBenchmark && (
          <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-medium text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Node.js Compute Verified ({activeProject?.projectCode}): Winning strategy{' '}
                <strong className="font-mono">{serverBenchmark.bestAlgo}</strong>
              </span>
            </div>
            <div className="font-mono text-emerald-900 dark:text-emerald-200">
              {serverBenchmark.sheetsRequired} sheet(s) · {serverBenchmark.efficiencyPct.toFixed(1)}% yield ·{' '}
              {serverBenchmark.executionTimeMs.toFixed(1)} ms
            </div>
          </div>
        )}

        {health ? (
          snapshots.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pe-3 font-medium text-start">Snapshot File</th>
                    <th className="py-2 px-3 font-medium text-start">Exported</th>
                    <th className="py-2 px-3 font-medium text-start">Records</th>
                    <th className="py-2 px-3 font-medium text-start">Size</th>
                    <th className="py-2 ps-3 font-medium text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.map((snap) => (
                    <tr
                      key={snap.filename}
                      className="border-b border-slate-100 dark:border-slate-800/70"
                    >
                      <td className="py-2 pe-3 font-mono font-medium">{snap.filename}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {snap.exportedAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2 px-3 font-mono">{snap.recordCount}</td>
                      <td className="py-2 px-3 font-mono">
                        {(snap.sizeBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="py-2 ps-3 text-end space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyServer}
                          onClick={() => void handleRestoreServerSnapshot(snap.filename)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          disabled={busyServer}
                          onClick={() => void handleDeleteServerSnapshot(snap.filename)}
                          aria-label={`Delete ${snap.filename}`}
                          className="p-1 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
              No server snapshots saved yet. Click <strong>Save Snapshot to Node.js</strong> to store a full workspace backup on disk.
            </div>
          )
        ) : (
          <div className="p-4 rounded bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
            Running without a connected Node.js Express server (e.g. static GitHub Pages). Start locally or in production with{' '}
            <code className="font-mono">npm start</code> or Docker to enable server compute and snapshot storage.
          </div>
        )}
      </section>

      {/* Automated CI/CD Pipeline Blueprint */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">GitHub Actions Deployment Pipeline</h2>
          <p className="text-xs text-slate-500">
            Configured in <code className="font-mono">.github/workflows/deploy.yml</code>,{' '}
            <code className="font-mono">.github/workflows/test.yml</code>, and{' '}
            <code className="font-mono">Dockerfile</code>. Every push to <code className="font-mono">main</code> or manual Action dispatch runs this 4-stage pipeline:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          {[
            {
              stage: 'Stage 1 · Verify',
              title: 'TypeScript + Vitest',
              desc: 'Runs tsc --noEmit and all Vitest engine & IndexedDB tests on Node 22.',
              cardClass: 'border-cyan-200/80 dark:border-cyan-800/50 bg-cyan-50/50 dark:bg-cyan-950/25',
              stageClass: 'text-cyan-700 dark:text-cyan-300',
            },
            {
              stage: 'Stage 2 · Smoke Test',
              title: 'Node.js Server Check',
              desc: 'Builds dist/ and verifies node server.ts responds 200 OK on /api/health.',
              cardClass: 'border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/25',
              stageClass: 'text-emerald-700 dark:text-emerald-300',
            },
            {
              stage: 'Stage 3 · Pages Deploy',
              title: 'GitHub Pages Static PWA',
              desc: 'Rebuilds with repo base path and deploys offline PWA via deploy-pages@v4.',
              cardClass: 'border-amber-200/80 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/25',
              stageClass: 'text-amber-700 dark:text-amber-300',
            },
            {
              stage: 'Stage 4 · Node Bundle',
              title: 'Server + Docker Artifact',
              desc: 'Packages dist/, server.ts, engines, and Dockerfile for container hosting.',
              cardClass: 'border-violet-200/80 dark:border-violet-800/50 bg-violet-50/50 dark:bg-violet-950/25',
              stageClass: 'text-violet-700 dark:text-violet-300',
            },
          ].map((item) => (
            <div
              key={item.stage}
              className={`p-3.5 rounded-lg border ${item.cardClass}`}
            >
              <div className={`text-[11px] font-mono font-semibold ${item.stageClass}`}>
                {item.stage}
              </div>
              <div className="font-semibold mt-1">{item.title}</div>
              <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Remote GitHub Actions Dispatch & Monitor */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-3">
          <Rocket className="w-5 h-5 mt-0.5 text-amber-600 shrink-0" />
          <div>
            <h2 className="text-base font-semibold">Trigger & Monitor GitHub Actions Deployment</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect with a session-only GitHub token (Actions + Metadata/Contents scope) to dispatch{' '}
              <code className="font-mono">deploy.yml</code> and inspect live run outcomes.
            </p>
          </div>
        </div>

        <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Session Token Boundary:</strong> Tokens entered here stay solely in React memory for the current tab session and are never persisted or logged.
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="block md:col-span-2">
            <span className="text-slate-500">Session GitHub Token (actions:write, contents:read)</span>
            <input
              type="password"
              autoComplete="off"
              value={ghToken}
              onChange={(e) => setGhToken(e.target.value)}
              placeholder="Paste GitHub token for this session only"
              className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busyGh}
              onClick={() => void handleConnectGitHub()}
              className="w-full px-3 py-1.5 font-semibold rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:from-violet-500 hover:to-fuchsia-500 shadow-xs disabled:opacity-50"
            >
              {ghUser ? `Connected: @${ghUser.login}` : 'Connect GitHub Actions'}
            </button>
          </div>
        </div>

        {ghUser && (
          <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="block">
                <span className="text-slate-500">Repository</span>
                <select
                  value={selectedRepo}
                  onChange={(e) => setSelectedRepo(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {repos.map((r) => (
                    <option key={r.full_name} value={r.full_name}>
                      {r.full_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-slate-500">Workflow</span>
                <select
                  value={selectedWorkflow}
                  onChange={(e) => setSelectedWorkflow(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {workflows.length > 0 ? (
                    workflows.map((w) => (
                      <option key={w.id} value={String(w.id)}>
                        {w.name}
                      </option>
                    ))
                  ) : (
                    <option value="deploy.yml">deploy.yml</option>
                  )}
                </select>
              </label>

              <label className="block">
                <span className="text-slate-500">Branch</span>
                <input
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>

              <label className="block">
                <span className="text-slate-500">Target Mode</span>
                <select
                  value={targetMode}
                  onChange={(e) =>
                    setTargetMode(e.target.value as 'all' | 'github-pages' | 'node-bundle')
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="all">All (Pages + Node.js Bundle)</option>
                  <option value="github-pages">GitHub Pages Only</option>
                  <option value="node-bundle">Node.js Server Bundle Only</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyGh || !selectedRepo}
                onClick={() => void handleRefreshRuns()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border border-slate-200 dark:border-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh Workflows & Runs
              </button>
              <button
                type="button"
                disabled={busyGh || !selectedRepo}
                onClick={() => setConfirmDispatch(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded bg-amber-600 text-white hover:bg-amber-700"
              >
                <Rocket className="w-3.5 h-3.5" /> Trigger Action Deployment
              </button>
              {isSafeHttpsUrl(pagesInfo?.html_url) && (
                <a
                  href={pagesInfo.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 font-medium rounded border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                >
                  Open Live GitHub Pages <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {runs.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-start">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pe-3 font-medium text-start">Workflow</th>
                      <th className="py-2 px-3 font-medium text-start">Branch / Event</th>
                      <th className="py-2 px-3 font-medium text-start">Status</th>
                      <th className="py-2 px-3 font-medium text-start">Created</th>
                      <th className="py-2 ps-3 font-medium text-end">Run</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((run) => (
                      <tr
                        key={run.id}
                        className="border-b border-slate-100 dark:border-slate-800/70"
                      >
                        <td className="py-2 pe-3 font-medium">{run.name}</td>
                        <td className="py-2 px-3 font-mono text-slate-500">
                          {run.head_branch} · {run.event}
                        </td>
                        <td className="py-2 px-3 font-mono">
                          {run.status}
                          {run.conclusion ? ` (${run.conclusion})` : ''}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">
                          {run.created_at.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-2 ps-3 text-end">
                          {isSafeHttpsUrl(run.html_url) && (
                            <a
                              href={run.html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              Logs <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {confirmDispatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-semibold">Confirm GitHub Action Deployment</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Dispatch deployment workflow on repository <strong className="font-mono">{selectedRepo}</strong> (branch{' '}
              <strong className="font-mono">{branch}</strong>, mode <strong className="font-mono">{targetMode}</strong>)?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDispatch(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeDispatch()}
                className="px-4 py-1.5 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700"
              >
                Dispatch Workflow
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
