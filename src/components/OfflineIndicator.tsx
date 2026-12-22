import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-2 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl border border-[#342F4C] bg-[#331822] px-3.5 py-2 text-xs font-medium text-white shadow-lg pt-safe"
    >
      <WifiOff size={14} className="text-[#EF4444]" />
      <span>Sin conexión — Modo local disponible</span>
    </div>
  );
};
