import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  deleteRecord,
  exportFullBackup,
  getAllRecords,
  importFullBackup,
  putRecord,
  seedDatabaseIfEmpty,
  type DatabaseBackupBundle,
  type StoreName,
} from '../database/idb';
import { SEED_SETTINGS } from '../data/seedData';
import type {
  AppSettings,
  CostRecord,
  CutListPart,
  IndustrialPanel,
  LayeredMaterialTemplate,
  ModuleRoute,
  OffcutItem,
  OptimizationResult,
  PlywoodProduct,
  ProjectRecord,
  ProjectVersionSnapshot,
  SheetInventoryItem,
  SupplierRecord,
  SyncHistoryRecord,
  TimberSpecies,
} from '../types/domain';

interface AppContextValue {
  ready: boolean;
  error: string | null;
  route: ModuleRoute;
  setRoute: (r: ModuleRoute) => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  activeProjectId: string;
  setActiveProjectId: (id: string) => void;

  timberSpecies: TimberSpecies[];
  plywood: PlywoodProduct[];
  industrialPanels: IndustrialPanel[];
  layeredTemplates: LayeredMaterialTemplate[];
  sheetInventory: SheetInventoryItem[];
  projects: ProjectRecord[];
  parts: CutListPart[];
  offcuts: OffcutItem[];
  suppliers: SupplierRecord[];
  cuttingLayouts: OptimizationResult[];
  projectVersions: ProjectVersionSnapshot[];
  costRecords: CostRecord[];
  syncHistory: SyncHistoryRecord[];

  saveRecord: <T extends { id: string }>(store: StoreName, item: T) => Promise<void>;
  removeRecord: (store: StoreName, id: string) => Promise<void>;
  reloadAll: () => Promise<void>;
  exportBackup: () => Promise<DatabaseBackupBundle>;
  restoreBackup: (bundle: DatabaseBackupBundle) => Promise<{ restoredStores: number; restoredRecords: number }>;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  notify: (message: string, type?: 'info' | 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const PREFS_KEY = 'timis_ui_prefs_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [route, setRouteState] = useState<ModuleRoute>('dashboard');
  const [settings, setSettings] = useState<AppSettings>(SEED_SETTINGS);
  const [activeProjectId, setActiveProjectId] = useState<string>('prj_exec_kitchen');

  const [timberSpecies, setTimberSpecies] = useState<TimberSpecies[]>([]);
  const [plywood, setPlywood] = useState<PlywoodProduct[]>([]);
  const [industrialPanels, setIndustrialPanels] = useState<IndustrialPanel[]>([]);
  const [layeredTemplates, setLayeredTemplates] = useState<LayeredMaterialTemplate[]>([]);
  const [sheetInventory, setSheetInventory] = useState<SheetInventoryItem[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [parts, setParts] = useState<CutListPart[]>([]);
  const [offcuts, setOffcuts] = useState<OffcutItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [cuttingLayouts, setCuttingLayouts] = useState<OptimizationResult[]>([]);
  const [projectVersions, setProjectVersions] = useState<ProjectVersionSnapshot[]>([]);
  const [costRecords, setCostRecords] = useState<CostRecord[]>([]);
  const [syncHistory, setSyncHistory] = useState<SyncHistoryRecord[]>([]);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3800);
  }, []);

  const setRoute = useCallback((r: ModuleRoute) => {
    setRouteState(r);
    if (typeof window !== 'undefined') {
      window.location.hash = `#/${r}`;
    }
  }, []);

  const applyHtmlAttributes = useCallback((cfg: AppSettings) => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    html.lang = cfg.language;
    html.dir = cfg.language === 'ar' ? 'rtl' : 'ltr';
    if (cfg.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      await seedDatabaseIfEmpty();
      const [
        sList,
        tList,
        pList,
        panList,
        layList,
        invList,
        prjList,
        prtList,
        offList,
        supList,
        optList,
        verList,
        cList,
        syncList,
      ] = await Promise.all([
        getAllRecords<AppSettings>('settings'),
        getAllRecords<TimberSpecies>('timber_species'),
        getAllRecords<PlywoodProduct>('plywood'),
        getAllRecords<IndustrialPanel>('industrial_panels'),
        getAllRecords<LayeredMaterialTemplate>('layered_materials'),
        getAllRecords<SheetInventoryItem>('sheet_inventory'),
        getAllRecords<ProjectRecord>('projects'),
        getAllRecords<CutListPart>('parts'),
        getAllRecords<OffcutItem>('offcuts'),
        getAllRecords<SupplierRecord>('suppliers'),
        getAllRecords<OptimizationResult>('cutting_layouts'),
        getAllRecords<ProjectVersionSnapshot>('project_versions'),
        getAllRecords<CostRecord>('cost_records'),
        getAllRecords<SyncHistoryRecord>('sync_history'),
      ]);

      let mergedSettings = sList[0] ?? SEED_SETTINGS;
      try {
        const localPrefs = localStorage.getItem(PREFS_KEY);
        if (localPrefs) {
          const parsed = JSON.parse(localPrefs) as Partial<AppSettings>;
          mergedSettings = { ...mergedSettings, ...parsed, id: 'app_settings' };
        }
      } catch {
        // Ignore corrupt localStorage prefs
      }

      setSettings(mergedSettings);
      applyHtmlAttributes(mergedSettings);
      setTimberSpecies(tList);
      setPlywood(pList);
      setIndustrialPanels(panList);
      setLayeredTemplates(layList);
      setSheetInventory(invList);
      setProjects(prjList);
      setParts(prtList);
      setOffcuts(offList);
      setSuppliers(supList);
      setCuttingLayouts(optList);
      setProjectVersions(verList);
      setCostRecords(cList);
      setSyncHistory(syncList);

      if (prjList.length > 0 && !prjList.some((p) => p.id === activeProjectId)) {
        setActiveProjectId(prjList[0].id);
      }
      setReady(true);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed initializing IndexedDB.');
      setReady(true);
    }
  }, [activeProjectId, applyHtmlAttributes]);

  useEffect(() => {
    void reloadAll();
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace(/^#\/?/, '') as ModuleRoute;
      if (hash) setRouteState(hash);
      const onHashChange = () => {
        const next = window.location.hash.replace(/^#\/?/, '') as ModuleRoute;
        if (next) setRouteState(next);
      };
      window.addEventListener('hashchange', onHashChange);
      return () => window.removeEventListener('hashchange', onHashChange);
    }
  }, [reloadAll]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const updated: AppSettings = { ...settings, ...patch, id: 'app_settings' };
      setSettings(updated);
      applyHtmlAttributes(updated);
      try {
        localStorage.setItem(
          PREFS_KEY,
          JSON.stringify({
            language: updated.language,
            numerals: updated.numerals,
            theme: updated.theme,
            defaultUnit: updated.defaultUnit,
          })
        );
      } catch {
        // ignore quota errors
      }
      await putRecord('settings', updated);
    },
    [applyHtmlAttributes, settings]
  );

  const saveRecord = useCallback(
    async <T extends { id: string }>(store: StoreName, item: T) => {
      await putRecord(store, item);
      await reloadAll();
    },
    [reloadAll]
  );

  const removeRecord = useCallback(
    async (store: StoreName, id: string) => {
      await deleteRecord(store, id);
      await reloadAll();
    },
    [reloadAll]
  );

  const restoreBackup = useCallback(
    async (bundle: DatabaseBackupBundle) => {
      const stats = await importFullBackup(bundle);
      await reloadAll();
      return stats;
    },
    [reloadAll]
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        error,
        route,
        setRoute,
        settings,
        updateSettings,
        activeProjectId,
        setActiveProjectId,
        timberSpecies,
        plywood,
        industrialPanels,
        layeredTemplates,
        sheetInventory,
        projects,
        parts,
        offcuts,
        suppliers,
        cuttingLayouts,
        projectVersions,
        costRecords,
        syncHistory,
        saveRecord,
        removeRecord,
        reloadAll,
        exportBackup: exportFullBackup,
        restoreBackup,
        toast,
        notify,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider.');
  return ctx;
}
