import { WifiOff } from 'lucide-react';
import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-900 px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur-md border border-slate-700/50 dark:border-slate-300/50"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 dark:text-amber-600 shrink-0" />
      <span>Offline Mode — All local tools working</span>
    </div>
  );
};
