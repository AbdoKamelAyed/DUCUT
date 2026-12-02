import type { DatabaseBackupBundle } from '../database/idb';

export interface GitHubRepoSummary {
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
}

export interface GitHubUserSummary {
  login: string;
  name: string | null;
  avatar_url: string;
}

export interface RemoteBackupCheck {
  exists: boolean;
  sha?: string;
  remoteBundle?: DatabaseBackupBundle;
  remoteExportedAt?: string;
  hasConflict: boolean;
  conflictReason?: string;
}

const GITHUB_API = 'https://api.github.com';

function buildHeaders(token: string): HeadersInit {
  if (!token || !token.trim()) {
    throw new Error('A GitHub access token is required in session memory.');
  }
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function verifyGitHubSession(token: string): Promise<GitHubUserSummary> {
  const res = await fetch(`${GITHUB_API}/user`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`GitHub authentication failed (${res.status}). Verify token permissions.`);
  }
  return (await res.json()) as GitHubUserSummary;
}

export async function listUserRepos(token: string): Promise<GitHubRepoSummary[]> {
  const res = await fetch(`${GITHUB_API}/user/repos?per_page=50&sort=updated`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch repositories (${res.status}).`);
  }
  return (await res.json()) as GitHubRepoSummary[];
}

export async function inspectRemoteBackup(params: {
  token: string;
  repoFullName: string;
  branch: string;
  path: string;
  lastKnownSyncAt?: string;
}): Promise<RemoteBackupCheck> {
  const cleanPath = params.path.replace(/^\/+/, '');
  const url = `${GITHUB_API}/repos/${params.repoFullName}/contents/${encodeURIComponent(cleanPath).replace(/%2F/g, '/')}?ref=${encodeURIComponent(params.branch)}`;
  const res = await fetch(url, { headers: buildHeaders(params.token) });

  if (res.status === 404) {
    return { exists: false, hasConflict: false };
  }
  if (!res.ok) {
    throw new Error(`Failed checking remote backup (${res.status}).`);
  }

  const data = (await res.json()) as { sha: string; content?: string };
  if (!data.content) {
    return { exists: true, sha: data.sha, hasConflict: false };
  }

  const rawJson = decodeBase64Utf8(data.content);
  const remoteBundle = JSON.parse(rawJson) as DatabaseBackupBundle;
  const remoteExportedAt = remoteBundle.exportedAt;

  let hasConflict = false;
  let conflictReason: string | undefined;
  if (
    params.lastKnownSyncAt &&
    remoteExportedAt &&
    new Date(remoteExportedAt).getTime() > new Date(params.lastKnownSyncAt).getTime()
  ) {
    hasConflict = true;
    conflictReason = `Remote backup (${remoteExportedAt}) is newer than your last sync (${params.lastKnownSyncAt}).`;
  }

  return {
    exists: true,
    sha: data.sha,
    remoteBundle,
    remoteExportedAt,
    hasConflict,
    conflictReason,
  };
}

export async function pushBackupToGitHub(params: {
  token: string;
  repoFullName: string;
  branch: string;
  path: string;
  bundle: DatabaseBackupBundle;
  existingSha?: string;
  commitMessage?: string;
}): Promise<{ commitSha: string; contentSha: string }> {
  const cleanPath = params.path.replace(/^\/+/, '');
  const url = `${GITHUB_API}/repos/${params.repoFullName}/contents/${encodeURIComponent(cleanPath).replace(/%2F/g, '/')}`;
  const content = encodeBase64Utf8(JSON.stringify(params.bundle, null, 2));

  const body: Record<string, unknown> = {
    message: params.commitMessage || `TIMIS backup snapshot (${params.bundle.exportedAt})`,
    content,
    branch: params.branch,
  };
  if (params.existingSha) {
    body.sha = params.existingSha;
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...buildHeaders(params.token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  const json = (await res.json()) as {
    commit?: { sha?: string };
    content?: { sha?: string };
  };
  return {
    commitSha: json.commit?.sha || '',
    contentSha: json.content?.sha || '',
  };
}
