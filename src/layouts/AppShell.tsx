import React, { useState } from 'react';
import {
  Boxes,
  Calculator,
  CircleDollarSign,
  Cpu,
  FileSpreadsheet,
  FolderKanban,
  Grid2x2,
  Layers,
  ListChecks,
  Menu,
  Moon,
  Recycle,
  Rocket,
  Ruler,
  ScanQrCode,
  Scissors,
  SlidersHorizontal,
  Sun,
  Trees,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { MODULE_LABELS, t } from '../config/i18n';
import { ToastManager } from '../components/ToastManager';
import { useNetworkAndFirebaseSyncToasts } from '../hooks/useToastManager';
import type { ModuleRoute } from '../types/domain';
import { OfflineBanner, PWAInstallButton } from '../components/PWAInstallButton';

type NavAccent = 'cyan' | 'emerald' | 'amber' | 'violet';

interface NavGroup {
  labelEn: string;
  labelAr: string;
  accent: NavAccent;
  items: { route: ModuleRoute; icon: React.FC<{ className?: string }> }[];
}

const ACCENT_STYLES: Record<
  NavAccent,
  {
    groupLabel: string;
    activeRow: string;
    activeIcon: string;
    idleIcon: string;
  }
> = {
  cyan: {
    groupLabel: 'text-sky-700 dark:text-sky-400',
    activeRow:
      'bg-sky-50/90 dark:bg-sky-950/40 text-sky-900 dark:text-sky-100 font-semibold border border-sky-200/90 dark:border-sky-800/60',
    activeIcon: 'bg-sky-600 text-white shadow-xs',
    idleIcon: 'bg-slate-100 dark:bg-slate-800/80 text-sky-600 dark:text-sky-400',
  },
  emerald: {
    groupLabel: 'text-emerald-700 dark:text-emerald-400',
    activeRow:
      'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 font-semibold border border-emerald-200/90 dark:border-emerald-800/60',
    activeIcon: 'bg-emerald-600 text-white shadow-xs',
    idleIcon: 'bg-slate-100 dark:bg-slate-800/80 text-emerald-600 dark:text-emerald-400',
  },
  amber: {
    groupLabel: 'text-amber-700 dark:text-amber-400',
    activeRow:
      'bg-amber-50/90 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 font-semibold border border-amber-200/90 dark:border-amber-800/60',
    activeIcon: 'bg-amber-600 text-white shadow-xs',
    idleIcon: 'bg-slate-100 dark:bg-slate-800/80 text-amber-600 dark:text-amber-400',
  },
  violet: {
    groupLabel: 'text-indigo-700 dark:text-indigo-400',
    activeRow:
      'bg-indigo-50/90 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100 font-semibold border border-indigo-200/90 dark:border-indigo-800/60',
    activeIcon: 'bg-indigo-600 text-white shadow-xs',
    idleIcon: 'bg-slate-100 dark:bg-slate-800/80 text-indigo-600 dark:text-indigo-400',
  },
};

const NAV_GROUPS: NavGroup[] = [
  {
    labelEn: 'Command & Clients',
    labelAr: 'لوحة التحكم والعملاء',
    accent: 'cyan',
    items: [
      { route: 'dashboard', icon: Cpu },
      { route: 'clients', icon: Users },
    ],
  },
  {
    labelEn: 'Material Intelligence',
    labelAr: 'قاعدة المواد الهندسية',
    accent: 'emerald',
    items: [
      { route: 'timber-db', icon: Trees },
      { route: 'plywood-db', icon: Layers },
      { route: 'panels-db', icon: Boxes },
      { route: 'layered-materials', icon: Grid2x2 },
      { route: 'sheet-stock', icon: Warehouse },
    ],
  },
  {
    labelEn: 'Engineering & Production',
    labelAr: 'الهندسة والتصنيع',
    accent: 'amber',
    items: [
      { route: 'timber-calc', icon: Calculator },
      { route: 'projects', icon: FolderKanban },
      { route: 'cut-list', icon: ListChecks },
      { route: 'optimization', icon: Scissors },
      { route: 'identification', icon: ScanQrCode },
      { route: 'edge-banding', icon: Ruler },
      { route: 'offcuts', icon: Recycle },
    ],
  },
  {
    labelEn: 'Costing & System',
    labelAr: 'التكاليف والنظام',
    accent: 'violet',
    items: [
      { route: 'costing', icon: CircleDollarSign },
      { route: 'reports', icon: FileSpreadsheet },
      { route: 'deployment', icon: Rocket },
      { route: 'settings', icon: SlidersHorizontal },
    ],
  },
];

const TimisBrandMark: React.FC = () => (
  <svg
    viewBox="0 0 28 28"
    className="w-7 h-7 shrink-0"
    fill="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="timisHexGrad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#06b6d4" />
        <stop offset="50%" stopColor="#10b981" />
        <stop offset="100%" stopColor="#f59e0b" />
      </linearGradient>
    </defs>
    <polygon
      points="14,2 25,8.5 25,19.5 14,26 3,19.5 3,8.5"
      stroke="url(#timisHexGrad)"
      strokeWidth="2"
      fill="url(#timisHexGrad)"
      fillOpacity="0.16"
    />
    <path
      d="M14 7.5V20.5M8.5 11L14 14.2L19.5 11"
      stroke="url(#timisHexGrad)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    settings,
    updateSettings,
    projects,
    activeProjectId,
    setActiveProjectId,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const lang = settings.language;
  const activeProject = projects.find((p) => p.id === activeProjectId);
  const activeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.route === route));

  useNetworkAndFirebaseSyncToasts(lang);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-e border-slate-200/90 dark:border-slate-800/90">
      <div className="relative px-4 py-3.5 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <TimisBrandMark />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            {t(lang, 'appName')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="absolute inset-x-0 bottom-0 h-[1.5px] timis-spectrum-line opacity-60" aria-hidden="true" />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Sidebar">
        {NAV_GROUPS.map((group) => {
          const palette = ACCENT_STYLES[group.accent];
          return (
            <div key={group.labelEn}>
              <div className={`px-2.5 mb-1.5 text-[11px] font-semibold tracking-wide ${palette.groupLabel}`}>
                {lang === 'ar' ? group.labelAr : group.labelEn}
              </div>
              <ul className="space-y-1">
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
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[13px] rounded-lg transition-colors text-start whitespace-nowrap ${
                          active
                            ? palette.activeRow
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 font-medium border border-transparent'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                            active ? palette.activeIcon : palette.idleIcon
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate">{MODULE_LABELS[itemRoute][lang]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col text-slate-900 dark:text-slate-100 timis-grid-canvas">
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
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="no-print sticky top-0 z-30 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/90 px-4 lg:px-6 py-2 sm:py-0 sm:h-14 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-500 dark:text-slate-400 hidden md:inline whitespace-nowrap">
                  TIMIS
                </span>
                <span className="text-slate-300 dark:text-slate-700 hidden md:inline">/</span>
                <h1
                  className={`font-display font-semibold truncate ${
                    activeGroup ? ACCENT_STYLES[activeGroup.accent].groupLabel : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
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
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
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
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                {settings.theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-700" />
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
                className="flex-1 sm:flex-initial w-full sm:w-auto sm:max-w-[230px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 truncate"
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

      <ToastManager language={lang} />
    </div>
  );
};
