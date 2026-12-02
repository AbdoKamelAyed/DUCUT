import React, { useEffect, useState } from 'react';
import {
  Building2,
  Cloud,
  Database,
  FolderPlus,
  LogIn,
  LogOut,
  Pencil,
  Play,
  Plus,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useFirebase } from '../firebase/FirebaseContext';
import {
  BLUEPRINT_LIMITS,
  createClientAccount,
  deleteClientAccount,
  subscribeToClientProjects,
  syncProjectToClient,
  updateClientAccount,
  type ClientAccount,
  type ClientCreditTier,
  type ClientFormInput,
  type ClientProjectRecord,
  type ClientStatus,
} from '../firebase/clientService';
import {
  estimateCostViaApi,
  fetchApiSpecs,
  fetchNodeServerHealth,
  queryIntegratedMaterials,
  validateClientViaApi,
  type ApiEndpointSpec,
} from '../services/nodeApi';

const EMPTY_CLIENT_FORM: ClientFormInput = {
  clientCode: '',
  companyName: '',
  contactName: '',
  email: '',
  phone: '',
  industry: 'Architectural Millwork',
  country: '',
  creditTier: 'standard',
  status: 'active',
  notes: '',
};

export const ClientsAndApisModule: React.FC = () => {
  const { projects, activeProjectId, parts, notify } = useApp();
  const {
    user,
    authReady,
    firestoreStatus,
    clients,
    firestoreError,
    reportSyncInterruption,
    signInWithGoogle,
    signOutUser,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<'clients' | 'apis'>('clients');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ClientFormInput>(EMPTY_CLIENT_FORM);
  const [busyClient, setBusyClient] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [clientProjects, setClientProjects] = useState<ClientProjectRecord[]>([]);

  // Integrated API Explorer State
  const [apiSpecs, setApiSpecs] = useState<ApiEndpointSpec[]>([]);
  const [apiTestResult, setApiTestResult] = useState<{
    endpoint: string;
    latencyMs: number;
    status: string;
    payload: unknown;
  } | null>(null);
  const [materialQuery, setMaterialQuery] = useState('Oak');
  const [materialCategory, setMaterialCategory] = useState('timber');
  const [busyApi, setBusyApi] = useState(false);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const activeProjectParts = parts.filter((p) => p.projectId === activeProject?.id);

  useEffect(() => {
    void fetchApiSpecs().then((res) => {
      if (res?.endpoints) setApiSpecs(res.endpoints);
    });
  }, []);

  useEffect(() => {
    if (!user || !selectedClientId) {
      setClientProjects([]);
      return;
    }
    const unsub = subscribeToClientProjects(
      user.uid,
      selectedClientId,
      (list) => setClientProjects(list),
      (err) => {
        reportSyncInterruption(err.message);
      }
    );
    return () => unsub();
  }, [user, selectedClientId, reportSyncInterruption]);

  const filteredClients = clients.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.clientCode} ${c.companyName} ${c.contactName} ${c.email} ${c.country || ''}`
      .toLowerCase()
      .includes(q);
  });

  const handleOpenNew = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_CLIENT_FORM,
      clientCode: `CLI-${String(clients.length + 101)}`,
    });
    setFormOpen(true);
  };

  const handleOpenEdit = (client: ClientAccount) => {
    setEditingId(client.id);
    setForm({
      clientCode: client.clientCode,
      companyName: client.companyName,
      contactName: client.contactName,
      email: client.email,
      phone: client.phone || '',
      industry: client.industry || '',
      country: client.country || '',
      creditTier: client.creditTier,
      status: client.status,
      notes: client.notes || '',
    });
    setFormOpen(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify('Sign in with Google first to persist clients in Firestore.', 'error');
      return;
    }
    setBusyClient(true);
    try {
      if (editingId) {
        await updateClientAccount(editingId, form);
        notify('Updated client record in Firebase Firestore.', 'success');
      } else {
        const newId = await createClientAccount(user.uid, form);
        setSelectedClientId(newId);
        notify('Saved new client account to Firebase Firestore.', 'success');
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save client.';
      reportSyncInterruption(msg);
    } finally {
      setBusyClient(false);
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    setBusyClient(true);
    try {
      await deleteClientAccount(clientId);
      if (selectedClientId === clientId) setSelectedClientId(null);
      notify('Deleted client account from Firestore.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      reportSyncInterruption(msg);
    } finally {
      setBusyClient(false);
    }
  };

  const handleSyncActiveProject = async (client: ClientAccount) => {
    if (!user || !activeProject) return;
    setBusyClient(true);
    try {
      const estRes = await estimateCostViaApi({
        project: activeProject,
        parts: activeProjectParts,
        pricingModel: 'per-sheet',
      }).catch(() => null);
      const totalQty = activeProjectParts.reduce((s, p) => s + p.quantity, 0);
      await syncProjectToClient({
        uid: user.uid,
        clientId: client.id,
        projectCode: activeProject.projectCode,
        name: activeProject.name,
        status: activeProject.status,
        currency: activeProject.currency || 'USD',
        estimatedCost: estRes?.estimate.totalCost ?? 0,
        partCount: totalQty,
      });
      setSelectedClientId(client.id);
      notify(`Synced ${activeProject.projectCode} to ${client.companyName} in Firestore.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync project.';
      reportSyncInterruption(msg);
    } finally {
      setBusyClient(false);
    }
  };

  const runApiProbe = async (
    endpointLabel: string,
    fn: () => Promise<unknown>
  ) => {
    setBusyApi(true);
    const t0 = performance.now();
    try {
      const payload = await fn();
      setApiTestResult({
        endpoint: endpointLabel,
        latencyMs: Number((performance.now() - t0).toFixed(1)),
        status: '200 OK',
        payload,
      });
    } catch (err) {
      setApiTestResult({
        endpoint: endpointLabel,
        latencyMs: Number((performance.now() - t0).toFixed(1)),
        status: '400 ERROR',
        payload: { error: err instanceof Error ? err.message : String(err) },
      });
    } finally {
      setBusyApi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Architecture Header & Mode Tabs */}
      <section className="bg-gradient-to-r from-white via-cyan-50/50 to-violet-50/50 dark:from-slate-900/95 dark:via-cyan-950/25 dark:to-violet-950/25 border border-cyan-200/70 dark:border-cyan-800/50 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Client Cloud Vault & Integrated REST APIs
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
              Firebase Firestore ({firestoreStatus}) · Owner-isolated security rules · Node.js Express Compute API
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => setActiveTab('clients')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'clients'
                ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" /> Firebase Clients ({clients.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('apis')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'apis'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" /> Integrated APIs ({apiSpecs.length})
          </button>
        </div>
      </section>

      {activeTab === 'clients' && (
        <div className="space-y-5">
          {/* Firebase Auth Gate */}
          <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            {!authReady ? (
              <div className="text-xs text-slate-500">Initializing Firebase Auth session...</div>
            ) : user ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-xs shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="text-xs">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {user.displayName || 'Workshop Engineer'}
                    </div>
                    <div className="text-emerald-700 dark:text-emerald-400 font-mono">
                      {user.email} · UID {user.uid.slice(0, 10)}…
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenNew}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Client Account
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-xs shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div className="text-xs">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      Sign In to Sync Client Accounts with Firebase Firestore
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Each engineer&apos;s client contacts, commercial tiers, and linked job quotes are protected by Firestore security rules.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 text-white hover:from-cyan-500 hover:to-indigo-500 shadow-xs whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4" /> Sign in with Google
                </button>
              </>
            )}
          </section>

          {firestoreError && (
            <div className="p-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-200 font-mono break-all">
              {firestoreError}
            </div>
          )}

          {user && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-8 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">Firestore Client Registry</h3>
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by code, company, contact..."
                    className="w-full sm:w-64 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>

                {filteredClients.length === 0 ? (
                  <div className="p-6 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 space-y-2">
                    <p>No client accounts stored in Firestore yet.</p>
                    <button
                      type="button"
                      onClick={handleOpenNew}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create First Client
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 pe-3 font-medium text-start">Code</th>
                          <th className="py-2 px-3 font-medium text-start">Company & Contact</th>
                          <th className="py-2 px-3 font-medium text-start">Tier · Status</th>
                          <th className="py-2 ps-3 font-medium text-end">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredClients.map((c) => {
                          const isSelected = selectedClientId === c.id;
                          return (
                            <tr
                              key={c.id}
                              onClick={() => setSelectedClientId(c.id)}
                              className={`cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-50/70 dark:bg-sky-950/30'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <td className="py-2.5 pe-3 font-mono font-semibold whitespace-nowrap">
                                {c.clientCode}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {c.companyName}
                                </div>
                                <div className="text-slate-500">
                                  {c.contactName} · {c.email}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 capitalize text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {c.creditTier} · {c.status}
                              </td>
                              <td
                                className="py-2.5 ps-3 text-end whitespace-nowrap space-x-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  disabled={busyClient}
                                  onClick={() => void handleSyncActiveProject(c)}
                                  title="Sync active project to this client"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50"
                                >
                                  <FolderPlus className="w-3 h-3" /> Sync Job
                                </button>
                                <button
                                  type="button"
                                  disabled={busyClient}
                                  onClick={() => handleOpenEdit(c)}
                                  aria-label={`Edit ${c.companyName}`}
                                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyClient}
                                  onClick={() => void handleDeleteClient(c.id)}
                                  aria-label={`Delete ${c.companyName}`}
                                  className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="xl:col-span-4 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold">Linked Client Projects</h3>
                {!selectedClientId ? (
                  <p className="text-xs text-slate-500">
                    Select a client row to view synced production jobs or click <strong>Sync Job</strong> to link {activeProject?.projectCode}.
                  </p>
                ) : clientProjects.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No jobs synced under this client yet. Click <strong>Sync Job</strong> on the client row to link {activeProject?.projectCode}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {clientProjects.map((jp) => (
                      <div
                        key={jp.id}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
                      >
                        <div className="flex justify-between font-mono">
                          <span className="font-semibold">{jp.projectCode}</span>
                          <span>
                            {jp.currency} {Number(jp.estimatedCost).toFixed(2)}
                          </span>
                        </div>
                        <div className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                          {jp.name}
                        </div>
                        <div className="mt-0.5 text-slate-500">
                          {jp.partCount} pcs · {jp.status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'apis' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-md bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center text-white shrink-0">
                <Server className="w-4 h-4" />
              </span>
              <h3 className="text-sm font-semibold">Integrated Node.js API Endpoints</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {apiSpecs.map((ep) => {
                const methodTone =
                  ep.method === 'GET'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : ep.method === 'DELETE'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400';
                return (
                  <div key={`${ep.method}-${ep.path}`} className="py-2.5">
                    <div className="flex items-center gap-2 font-mono">
                      <span className={`font-bold ${methodTone}`}>
                        {ep.method}
                      </span>
                      <span className="text-slate-900 dark:text-slate-100">{ep.path}</span>
                    </div>
                    <div className="mt-0.5 text-slate-500 dark:text-slate-400">{ep.summary}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-violet-700 dark:text-violet-300">
              Live API Integration Explorer
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select
                value={materialCategory}
                onChange={(e) => setMaterialCategory(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="timber">Timber Species</option>
                <option value="plywood">Plywood</option>
                <option value="panels">Industrial Panels</option>
                <option value="all">All Materials</option>
              </select>
              <input
                value={materialQuery}
                onChange={(e) => setMaterialQuery(e.target.value)}
                placeholder="Query keyword (e.g. Oak)"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={busyApi}
                onClick={() =>
                  void runApiProbe(`GET /api/materials?category=${materialCategory}&q=${materialQuery}`, () =>
                    queryIntegratedMaterials(materialCategory, materialQuery)
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-500 hover:to-teal-500 shadow-xs whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" /> Query Materials
              </button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                disabled={busyApi}
                onClick={() =>
                  void runApiProbe('GET /api/health', () => fetchNodeServerHealth())
                }
                className="px-3 py-1.5 font-medium rounded-lg border border-cyan-300/80 dark:border-cyan-800 bg-cyan-50/70 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-100/80 dark:hover:bg-cyan-900/50 whitespace-nowrap"
              >
                Test /api/health
              </button>
              <button
                type="button"
                disabled={busyApi || !activeProject}
                onClick={() =>
                  void runApiProbe('POST /api/costing/estimate', () =>
                    estimateCostViaApi({
                      project: activeProject,
                      parts: activeProjectParts,
                      pricingModel: 'per-sheet',
                    })
                  )
                }
                className="px-3 py-1.5 font-medium rounded-lg border border-amber-300/80 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/50 whitespace-nowrap"
              >
                Test /api/costing/estimate
              </button>
              <button
                type="button"
                disabled={busyApi}
                onClick={() =>
                  void runApiProbe('POST /api/clients/validate', () =>
                    validateClientViaApi({
                      clientCode: form.clientCode || 'CLI-TEST-01',
                      companyName: form.companyName || 'Precision Millwork Co',
                      contactName: form.contactName || 'Tariq Mansour',
                      email: form.email || 'procurement@millwork.example',
                      creditTier: 'preferred',
                      status: 'active',
                    })
                  )
                }
                className="px-3 py-1.5 font-medium rounded-lg border border-violet-300/80 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 hover:bg-violet-100/80 dark:hover:bg-violet-900/50 whitespace-nowrap"
              >
                Test /api/clients/validate
              </button>
            </div>

            {apiTestResult && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-sky-400">{apiTestResult.endpoint}</span>
                  <span className="text-emerald-400">
                    {apiTestResult.status} · {apiTestResult.latencyMs} ms
                  </span>
                </div>
                <pre className="text-[11px] font-mono overflow-x-auto max-h-72 text-slate-300">
                  {JSON.stringify(apiTestResult.payload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Client Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveClient}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 space-y-4"
          >
            <h3 className="text-base font-semibold">
              {editingId ? 'Edit Client Account' : 'New Client Account (Firestore)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-slate-500">Client Code *</span>
                <input
                  required
                  maxLength={BLUEPRINT_LIMITS.maxClientCode}
                  value={form.clientCode}
                  onChange={(e) => setForm({ ...form, clientCode: e.target.value })}
                  placeholder="CLI-101"
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono uppercase"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Company Name *</span>
                <input
                  required
                  maxLength={BLUEPRINT_LIMITS.maxCompanyName}
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Contact Person *</span>
                <input
                  required
                  maxLength={BLUEPRINT_LIMITS.maxContactName}
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Email *</span>
                <input
                  required
                  type="email"
                  maxLength={BLUEPRINT_LIMITS.maxEmail}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Phone</span>
                <input
                  maxLength={BLUEPRINT_LIMITS.maxPhone}
                  value={form.phone || ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Country</span>
                <input
                  maxLength={BLUEPRINT_LIMITS.maxCountry}
                  value={form.country || ''}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Credit Tier</span>
                <select
                  value={form.creditTier}
                  onChange={(e) =>
                    setForm({ ...form, creditTier: e.target.value as ClientCreditTier })
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="standard">Standard</option>
                  <option value="preferred">Preferred</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Status</span>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="active">Active</option>
                  <option value="on-hold">On Hold</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
            </div>
            <label className="block text-xs">
              <span className="text-slate-500">Delivery & Manufacturing Notes</span>
              <textarea
                rows={2}
                maxLength={BLUEPRINT_LIMITS.maxNotes}
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyClient}
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-sky-600 text-white hover:bg-sky-500"
              >
                {editingId ? 'Save Changes' : 'Save Client to Firestore'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
