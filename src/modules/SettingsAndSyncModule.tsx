import React, { useState } from 'react';
import { CheckCircle2, Download, Github, RefreshCw, ShieldAlert, Upload } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { runDatabaseIntegrityCheck, type DatabaseBackupBundle, type IntegrityCheckReport } from '../database/idb';
import { exportJsonFile } from '../services/exportService';
import {
  inspectRemoteBackup,
  listUserRepos,
  pushBackupToGitHub,
  verifyGitHubSession,
  type GitHubRepoSummary,
  type GitHubUserSummary,
  type RemoteBackupCheck,
} from '../services/githubSync';

export const SettingsAndSyncModule: React.FC = () => {
  const {
    settings,
    updateSettings,
    exportBackup,
    restoreBackup,
    syncHistory,
    saveRecord,
    notify,
  } = useApp();

  const [integrity, setIntegrity] = useState<IntegrityCheckReport | null>(null);

  // Ephemeral in-memory GitHub token ONLY (never stored in localStorage, IndexedDB, or source)
  const [patToken, setPatToken] = useState('');
  const [ghUser, setGhUser] = useState<GitHubUserSummary | null>(null);
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [selectedRepo, setSelectedRepo] = useState(settings.githubRepo || '');
  const [branch, setBranch] = useState(settings.githubBranch || 'main');
  const [backupPath, setBackupPath] = useState(settings.githubBackupPath || 'timis-backup.json');
  const [remoteCheck, setRemoteCheck] = useState<RemoteBackupCheck | null>(null);
  const [busySync, setBusySync] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'push' | 'pull' | null>(null);

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bundle = JSON.parse(await file.text()) as DatabaseBackupBundle;
      const stats = await restoreBackup(bundle);
      notify(`Restored ${stats.restoredRecords} records across ${stats.restoredStores} stores.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup restore failed.', 'error');
    }
    e.target.value = '';
  };

  const handleConnectGitHub = async () => {
    if (!patToken.trim()) {
      notify('Enter a fine-grained GitHub token in session memory.', 'error');
      return;
    }
    setBusySync(true);
    try {
      const user = await verifyGitHubSession(patToken);
      const repoList = await listUserRepos(patToken);
      setGhUser(user);
      setRepos(repoList);
      if (!selectedRepo && repoList[0]) {
        setSelectedRepo(repoList[0].full_name);
        setBranch(repoList[0].default_branch);
      }
      notify(`Connected to GitHub as @${user.login} (session memory only).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'GitHub connection failed.', 'error');
    } finally {
      setBusySync(false);
    }
  };

  const handleCheckRemote = async () => {
    if (!patToken || !selectedRepo) return;
    setBusySync(true);
    try {
      const lastPush = syncHistory.find((s) => s.repo === selectedRepo && s.status === 'success');
      const res = await inspectRemoteBackup({
        token: patToken,
        repoFullName: selectedRepo,
        branch,
        path: backupPath,
        lastKnownSyncAt: lastPush?.timestamp,
      });
      setRemoteCheck(res);
      await updateSettings({ githubRepo: selectedRepo, githubBranch: branch, githubBackupPath: backupPath });
      notify(res.hasConflict ? 'Remote sync conflict detected.' : 'Remote status checked.', res.hasConflict ? 'error' : 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Remote check failed.', 'error');
    } finally {
      setBusySync(false);
    }
  };

  const executeConfirmedPush = async () => {
    setConfirmAction(null);
    if (!patToken || !selectedRepo) return;
    setBusySync(true);
    try {
      const bundle = await exportBackup();
      const res = await pushBackupToGitHub({
        token: patToken,
        repoFullName: selectedRepo,
        branch,
        path: backupPath,
        bundle,
        existingSha: remoteCheck?.sha,
      });
      await saveRecord('sync_history', {
        id: `sync_${Date.now()}`,
        timestamp: bundle.exportedAt,
        repo: selectedRepo,
        branch,
        path: backupPath,
        direction: 'push',
        status: 'success',
        commitSha: res.commitSha,
        message: 'Pushed full IndexedDB backup JSON to GitHub.',
      });
      notify(`Backup committed (${res.commitSha.slice(0, 7)}).`, 'success');
      await handleCheckRemote();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'GitHub upload failed.', 'error');
    } finally {
      setBusySync(false);
    }
  };

  const executeConfirmedPull = async () => {
    setConfirmAction(null);
    if (!remoteCheck?.remoteBundle) return;
    setBusySync(true);
    try {
      const stats = await restoreBackup(remoteCheck.remoteBundle);
      await saveRecord('sync_history', {
        id: `sync_${Date.now()}`,
        timestamp: new Date().toISOString(),
        repo: selectedRepo,
        branch,
        path: backupPath,
        direction: 'pull',
        status: 'success',
        message: `Restored ${stats.restoredRecords} records from remote GitHub backup.`,
      });
      notify(`Restored ${stats.restoredRecords} records from GitHub.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Remote restore failed.', 'error');
    } finally {
      setBusySync(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Localization & Workspace Preferences */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <h2 className="text-base font-semibold">Workspace Preferences & Localization</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <label className="block">
            <span className="text-xs text-slate-500">Language & Layout Direction</span>
            <select
              value={settings.language}
              onChange={(e) => void updateSettings({ language: e.target.value as 'en' | 'ar' })}
              className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="en">English (LTR)</option>
              <option value="ar">العربية (RTL)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">Numeral System</span>
            <select
              value={settings.numerals}
              onChange={(e) => void updateSettings({ numerals: e.target.value as 'western' | 'arabic' })}
              className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="western">Western (0–9)</option>
              <option value="arabic">Arabic-Indic (٠–٩)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">Theme</span>
            <select
              value={settings.theme}
              onChange={(e) => void updateSettings({ theme: e.target.value as 'light' | 'dark' })}
              className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">Default Saw Kerf (mm)</span>
            <input
              type="number"
              step="0.5"
              value={settings.defaultKerfMm}
              onChange={(e) => void updateSettings({ defaultKerfMm: Number(e.target.value) })}
              className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </label>
        </div>
      </section>

      {/* IndexedDB Backup, Restore & Integrity */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">IndexedDB Local Database & Portability</h2>
            <p className="text-xs text-slate-500">
              All 16 industrial stores persist offline in IndexedDB with portable JSON backup & integrity checks.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                const rep = await runDatabaseIntegrityCheck();
                setIntegrity(rep);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Run Integrity Check
            </button>
            <button
              type="button"
              onClick={async () => {
                const bundle = await exportBackup();
                exportJsonFile(bundle, `timis-full-backup-${bundle.exportedAt.slice(0, 10)}.json`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
            >
              <Download className="w-3.5 h-3.5" /> Export Full Backup JSON
            </button>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700">
              <Upload className="w-3.5 h-3.5" /> Restore Backup JSON
              <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>
        </div>

        {integrity && (
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-800 text-xs space-y-2">
            <div className="font-semibold">
              Integrity Status: {integrity.healthy ? 'Healthy (0 issues)' : `${integrity.issues.length} issue(s) found`}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              {Object.entries(integrity.storeCounts).map(([store, count]) => (
                <div key={store} className="flex justify-between">
                  <span className="text-slate-500">{store}:</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Optional GitHub Sync */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-3">
          <Github className="w-5 h-5 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-base font-semibold">Optional GitHub Repository Backup & Sync</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect a repository to push/pull portable JSON project snapshots via the GitHub REST API.
            </p>
          </div>
        </div>

        <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Security & Architecture Notice:</strong> GitHub Pages is a static frontend-only host. Tokens entered here are kept strictly in React session memory (never persisted to localStorage, IndexedDB, URLs, or committed code) and cleared on page reload. For team-wide OAuth authentication, use a dedicated authorization proxy rather than embedding client secrets. Do not use GitHub commits as a substitute for a transactional multi-user database.
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="block md:col-span-2">
            <span className="text-slate-500">Session GitHub Fine-Grained Token (repo contents read/write)</span>
            <input
              type="password"
              autoComplete="off"
              value={patToken}
              onChange={(e) => setPatToken(e.target.value)}
              placeholder="Paste token for this session only (never stored)"
              className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busySync}
              onClick={handleConnectGitHub}
              className="w-full px-3 py-1.5 font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50"
            >
              {ghUser ? `Connected: @${ghUser.login}` : 'Connect GitHub Session'}
            </button>
          </div>
        </div>

        {ghUser && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-slate-500">Repository</span>
                <select
                  value={selectedRepo}
                  onChange={(e) => setSelectedRepo(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {repos.map((r) => (
                    <option key={r.full_name} value={r.full_name}>{r.full_name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Branch</span>
                <input value={branch} onChange={(e) => setBranch(e.target.value)} className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-slate-500">Backup JSON Path</span>
                <input value={backupPath} onChange={(e) => setBackupPath(e.target.value)} className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busySync}
                onClick={handleCheckRemote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border border-slate-200 dark:border-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Inspect Remote Status
              </button>
              <button
                type="button"
                disabled={busySync || !selectedRepo}
                onClick={() => setConfirmAction('push')}
                className="px-3 py-1.5 font-medium rounded bg-amber-600 text-white hover:bg-amber-700"
              >
                Push Local Backup to GitHub
              </button>
              <button
                type="button"
                disabled={busySync || !remoteCheck?.remoteBundle}
                onClick={() => setConfirmAction('pull')}
                className="px-3 py-1.5 font-medium rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                Pull & Restore Remote Backup
              </button>
            </div>

            {remoteCheck && (
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-800 font-mono">
                {remoteCheck.exists
                  ? `Remote backup found (exported ${remoteCheck.remoteExportedAt || 'unknown'}). ${
                      remoteCheck.hasConflict ? `CONFLICT: ${remoteCheck.conflictReason}` : 'No conflict detected.'
                    }`
                  : 'No remote backup file exists at this path yet.'}
              </div>
            )}
          </div>
        )}

        {syncHistory.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="font-semibold mb-1.5">Backup & Sync History</div>
            <ul className="space-y-1 font-mono">
              {syncHistory.slice(0, 6).map((s) => (
                <li key={s.id} className="flex justify-between">
                  <span>[{s.direction.toUpperCase()}] {s.repo}/{s.path}</span>
                  <span>{s.timestamp.slice(0, 16).replace('T', ' ')} · {s.status}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-semibold">
              {confirmAction === 'push' ? 'Confirm Remote Push' : 'Confirm Remote Restore'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {confirmAction === 'push'
                ? `This will overwrite "${backupPath}" on branch "${branch}" of "${selectedRepo}" with your current IndexedDB backup.`
                : `This will replace local IndexedDB stores with the snapshot downloaded from "${selectedRepo}/${backupPath}".`}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmAction(null)} className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button
                type="button"
                onClick={() =>
                  confirmAction === 'push' ? void executeConfirmedPush() : void executeConfirmedPull()
                }
                className="px-4 py-1.5 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
