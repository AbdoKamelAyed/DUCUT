import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Info,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useToastManager } from '../hooks/useToastManager';
import { getToastSourceLabel, type ToastNotification } from '../services/syncNotifications';
import type { Language } from '../types/domain';

interface ToastToneClasses {
  shell: string;
  topBar: string;
  iconBox: string;
  kicker: string;
  title: string;
}

function getToneClasses(type: ToastNotification['type']): ToastToneClasses {
  switch (type) {
    case 'error':
      return {
        shell:
          'bg-white/95 dark:bg-slate-950/92 border-rose-300/90 dark:border-rose-500/45 text-slate-900 dark:text-slate-100 shadow-lg shadow-rose-500/10',
        topBar: 'bg-gradient-to-r from-rose-500 via-red-500 to-orange-500',
        iconBox: 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-sm shadow-rose-600/25',
        kicker: 'text-rose-700 dark:text-rose-400',
        title: 'text-slate-900 dark:text-white',
      };
    case 'warning':
      return {
        shell:
          'bg-white/95 dark:bg-slate-950/92 border-amber-300/90 dark:border-amber-500/45 text-slate-900 dark:text-slate-100 shadow-lg shadow-amber-500/10',
        topBar: 'bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-500',
        iconBox: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-600/25',
        kicker: 'text-amber-700 dark:text-amber-400',
        title: 'text-slate-900 dark:text-white',
      };
    case 'success':
      return {
        shell:
          'bg-white/95 dark:bg-slate-950/92 border-emerald-300/90 dark:border-emerald-500/45 text-slate-900 dark:text-slate-100 shadow-lg shadow-emerald-500/10',
        topBar: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500',
        iconBox: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-600/25',
        kicker: 'text-emerald-700 dark:text-emerald-400',
        title: 'text-slate-900 dark:text-white',
      };
    default:
      return {
        shell:
          'bg-white/95 dark:bg-slate-950/92 border-cyan-300/90 dark:border-cyan-500/45 text-slate-900 dark:text-slate-100 shadow-lg shadow-cyan-500/10',
        topBar: 'bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500',
        iconBox: 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-sm shadow-cyan-600/25',
        kicker: 'text-cyan-700 dark:text-cyan-400',
        title: 'text-slate-900 dark:text-white',
      };
  }
}

function resolveToastIcon(item: ToastNotification): React.FC<{ className?: string }> {
  if (item.source === 'network') {
    return item.type === 'warning' || item.type === 'error' ? WifiOff : Wifi;
  }
  if (item.source === 'firebase') {
    return item.type === 'warning' || item.type === 'error' ? CloudOff : Cloud;
  }
  if (item.type === 'success') return CheckCircle2;
  if (item.type === 'error' || item.type === 'warning') return AlertTriangle;
  return Info;
}

export interface ToastManagerProps {
  language?: Language;
}

export const ToastManager: React.FC<ToastManagerProps> = ({ language = 'en' }) => {
  const { toasts, dismissToast, pauseToast, resumeToast } = useToastManager();

  return (
    <div
      role="region"
      aria-label="System notifications"
      aria-live="polite"
      className="no-print fixed bottom-4 end-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((item) => {
        const tone = getToneClasses(item.type);
        const Icon = resolveToastIcon(item);
        const sourceLabel = getToastSourceLabel(item.source, item.type, language);

        return (
          <div
            key={item.id}
            role={item.type === 'error' || item.type === 'warning' ? 'alert' : 'status'}
            data-toast-source={item.source}
            onMouseEnter={() => pauseToast(item.id)}
            onMouseLeave={() => resumeToast(item.id)}
            onFocus={() => pauseToast(item.id)}
            onBlur={() => resumeToast(item.id)}
            className={`pointer-events-auto relative overflow-hidden rounded-xl border backdrop-blur-xl timis-toast-enter ${tone.shell}`}
          >
            <div className={`h-[2px] w-full ${tone.topBar}`} aria-hidden="true" />
            <div className="p-3.5 flex items-start gap-3">
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tone.iconBox}`}
              >
                <Icon className="w-4 h-4" />
              </span>

              <div className="flex-1 min-w-0">
                <div className={`text-[11px] font-semibold tracking-wide ${tone.kicker}`}>
                  {sourceLabel}
                </div>
                {item.title && (
                  <div className={`mt-0.5 font-display font-semibold text-[13px] leading-snug ${tone.title}`}>
                    {item.title}
                  </div>
                )}
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                  {item.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Dismiss notification"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
