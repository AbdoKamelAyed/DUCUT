import React, { useState } from 'react';
import {
  Archive,
  Calculator,
  ClipboardList,
  DollarSign,
  FileSpreadsheet,
  FolderKanban,
  Grid2x2,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  QrCode,
  Ruler,
  Scissors,
  Settings,
  Sun,
  Trees,
  X,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { MODULE_LABELS, t } from '../config/i18n';
import type { ModuleRoute } from '../types/domain';
import { OfflineBanner, PWAInstallButton } from '../components/PWAInstallButton';

interface NavGroup {
  labelEn: string;
  labelAr: string;
  items: { route: ModuleRoute; icon: React.FC<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelEn: 'Workspace',
    labelAr: 'مساحة العمل',
    items: [{ route: 'dashboard', icon: LayoutDashboard }],
  },
  {
    labelEn: 'Material Intelligence',
    labelAr: 'قاعدة المواد الهندسية',
    items: [
      { route: 'timber-db', icon: Trees },
      { route: 'plywood-db', icon: Layers },
      { route: 'panels-db', icon: Package },
      { route: 'layered-materials', icon: Grid2x2 },
      { route: 'sheet-stock', icon: Archive },
    ],
  },
  {
    labelEn: 'Engineering & Production',
    labelAr: 'الهندسة والتصنيع',
    items: [
      { route: 'timber-calc', icon: Calculator },
      { route: 'projects', icon: FolderKanban },
      { route: 'cut-list', icon: ClipboardList },
      { route: 'optimization', icon: Scissors },
      { route: 'identification', icon: QrCode },
      { route: 'edge-banding', icon: Ruler },
      { route: 'offcuts', icon: Archive },
    ],
  },
  {
    labelEn: 'Costing & System',
    labelAr: 'التكاليف والنظام',
    items: [
      { route: 'costing', icon: DollarSign },
      { route: 'reports', icon: FileSpreadsheet },
      { route: 'settings', icon: Settings },
    ],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    settings,
    updateSettings,
    projects,
    activeProjectId,
    setActiveProjectId,
    toast,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const lang = settings.language;
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
          {t(lang, 'appName')}
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Sidebar">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelEn}>
            <div className="px-2.5 mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? group.labelAr : group.labelEn}
            </div>
            <ul className="space-y-0.5">
              {group.items.map(({ route: itemRoute, icon: Icon }) => {
                const active = route === itemRoute;
                return (
                  <li key={itemRoute}>
                    <button
                      type="button"
                      onClick={() => {
                        setRoute(itemRoute);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-md transition-colors text-start whitespace-nowrap ${
                        active
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{MODULE_LABELS[itemRoute][lang]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <OfflineBanner />
      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2 sm:py-0 sm:h-14 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-500 dark:text-slate-400 hidden md:inline whitespace-nowrap">
                  TIMIS
                </span>
                <span className="text-slate-300 dark:text-slate-700 hidden md:inline">/</span>
                <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {MODULE_LABELS[route][lang]}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 sm:order-3">
              <button
                type="button"
                onClick={() =>
                  void updateSettings({ language: lang === 'en' ? 'ar' : 'en' })
                }
                aria-label="Switch language between English and Arabic"
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {lang === 'en' ? 'العربية' : 'EN'}
              </button>

              <button
                type="button"
                onClick={() =>
                  void updateSettings({
                    theme: settings.theme === 'dark' ? 'light' : 'dark',
                  })
                }
                aria-label="Toggle light or dark theme"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                {settings.theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <PWAInstallButton />
            </div>

            <div className="w-full sm:w-auto sm:ms-auto sm:order-2 flex items-center gap-2">
              <label
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:sr-only whitespace-nowrap"
                htmlFor="active-project-select"
              >
                {t(lang, 'activeProject')}
              </label>
              <select
                id="active-project-select"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="flex-1 sm:flex-initial w-full sm:w-auto sm:max-w-[230px] px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 truncate"
                title={activeProject?.name || t(lang, 'activeProject')}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} · {p.name}
                  </option>
                ))}
              </select>
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {toast && (
        <div
          role="alert"
          className={`no-print fixed bottom-4 end-4 z-50 px-4 py-2.5 rounded-md text-xs font-medium border shadow-sm ${
            toast.type === 'error'
              ? 'bg-red-50 dark:bg-red-950 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
              : toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
