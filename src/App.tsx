import React, { Suspense, lazy } from 'react';
import { AppProvider, useApp } from './app/AppContext';
import { FirebaseProvider } from './firebase/FirebaseContext';
import { ToastProvider } from './hooks/useToastManager';
import { ErrorBoundary } from './components/ErrorBoundary';
import { t } from './config/i18n';
import { AppShell } from './layouts/AppShell';

const DashboardModule = lazy(() =>
  import('./modules/DashboardModule').then((m) => ({ default: m.DashboardModule }))
);
const TimberDatabaseModule = lazy(() =>
  import('./modules/TimberDatabaseModule').then((m) => ({ default: m.TimberDatabaseModule }))
);
const TimberCalculatorModule = lazy(() =>
  import('./modules/TimberCalculatorModule').then((m) => ({ default: m.TimberCalculatorModule }))
);
const PlywoodDatabaseModule = lazy(() =>
  import('./modules/PlywoodDatabaseModule').then((m) => ({ default: m.PlywoodDatabaseModule }))
);
const IndustrialPanelsModule = lazy(() =>
  import('./modules/IndustrialPanelsModule').then((m) => ({ default: m.IndustrialPanelsModule }))
);
const LayeredMaterialsModule = lazy(() =>
  import('./modules/LayeredMaterialsModule').then((m) => ({ default: m.LayeredMaterialsModule }))
);
const SheetInventoryModule = lazy(() =>
  import('./modules/SheetInventoryModule').then((m) => ({ default: m.SheetInventoryModule }))
);
const ProjectsModule = lazy(() =>
  import('./modules/ProjectsModule').then((m) => ({ default: m.ProjectsModule }))
);
const CutListModule = lazy(() =>
  import('./modules/CutListModule').then((m) => ({ default: m.CutListModule }))
);
const CuttingOptimizationModule = lazy(() =>
  import('./modules/CuttingOptimizationModule').then((m) => ({
    default: m.CuttingOptimizationModule,
  }))
);
const IdentificationModule = lazy(() =>
  import('./modules/IdentificationModule').then((m) => ({ default: m.IdentificationModule }))
);
const EdgeBandingModule = lazy(() =>
  import('./modules/EdgeBandingModule').then((m) => ({ default: m.EdgeBandingModule }))
);
const OffcutsModule = lazy(() =>
  import('./modules/OffcutsModule').then((m) => ({ default: m.OffcutsModule }))
);
const CostingModule = lazy(() =>
  import('./modules/CostingModule').then((m) => ({ default: m.CostingModule }))
);
const ReportsModule = lazy(() =>
  import('./modules/ReportsModule').then((m) => ({ default: m.ReportsModule }))
);
const ClientsAndApisModule = lazy(() =>
  import('./modules/ClientsAndApisModule').then((m) => ({
    default: m.ClientsAndApisModule,
  }))
);
const ActionDeploymentModule = lazy(() =>
  import('./modules/ActionDeploymentModule').then((m) => ({
    default: m.ActionDeploymentModule,
  }))
);
const SettingsAndSyncModule = lazy(() =>
  import('./modules/SettingsAndSyncModule').then((m) => ({ default: m.SettingsAndSyncModule }))
);

const ModuleRouter: React.FC = () => {
  const { ready, error, route, settings, reloadAll } = useApp();

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-600 dark:text-slate-300">
        {t(settings.language, 'loading')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 rounded-lg p-6">
          <h2 className="text-base font-semibold text-red-700 dark:text-red-300">
            Database Initialization Error
          </h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{error}</p>
          <button
            type="button"
            onClick={() => void reloadAll()}
            className="mt-4 px-4 py-2 text-xs font-medium rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
          >
            Retry Database Load
          </button>
        </div>
      </div>
    );
  }

  const renderActiveModule = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardModule />;
      case 'timber-db':
        return <TimberDatabaseModule />;
      case 'timber-calc':
        return <TimberCalculatorModule />;
      case 'plywood-db':
        return <PlywoodDatabaseModule />;
      case 'panels-db':
        return <IndustrialPanelsModule />;
      case 'layered-materials':
        return <LayeredMaterialsModule />;
      case 'sheet-stock':
        return <SheetInventoryModule />;
      case 'projects':
        return <ProjectsModule />;
      case 'cut-list':
        return <CutListModule />;
      case 'optimization':
        return <CuttingOptimizationModule />;
      case 'identification':
        return <IdentificationModule />;
      case 'edge-banding':
        return <EdgeBandingModule />;
      case 'offcuts':
        return <OffcutsModule />;
      case 'costing':
        return <CostingModule />;
      case 'reports':
        return <ReportsModule />;
      case 'clients':
        return <ClientsAndApisModule />;
      case 'deployment':
        return <ActionDeploymentModule />;
      case 'settings':
        return <SettingsAndSyncModule />;
      default:
        return <DashboardModule />;
    }
  };

  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="p-8 text-center text-xs text-slate-500">
            {t(settings.language, 'loading')}
          </div>
        }
      >
        {renderActiveModule()}
      </Suspense>
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <FirebaseProvider>
          <AppProvider>
            <ModuleRouter />
          </AppProvider>
        </FirebaseProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
