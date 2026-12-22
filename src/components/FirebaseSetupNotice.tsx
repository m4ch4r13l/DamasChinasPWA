import React from 'react';
import { Database, ExternalLink } from 'lucide-react';

interface FirebaseSetupNoticeProps {
  compact?: boolean;
}

export const FirebaseSetupNotice: React.FC<FirebaseSetupNoticeProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="rounded-xl border border-[#342F4C] bg-[#1D1A2B] p-4">
        <div className="flex items-start gap-3">
          <Database size={18} className="mt-0.5 shrink-0 text-[#06B6D4]" />
          <div className="text-xs leading-relaxed text-[#9490A8]">
            <p className="font-semibold text-white">Falta conectar tu proyecto Firebase</p>
            <p className="mt-1">
              Pega <code className="font-mono text-[#9D6BFF]">firebaseConfig</code> y tu{' '}
              <code className="font-mono text-[#06B6D4]">FIRESTORE_DATABASE_ID</code> con nombre en{' '}
              <code className="font-mono text-white">src/firebase.ts</code> para activar las salas en vivo con Android.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#342F4C] bg-[#1F1C2E]">
          <Database size={20} className="text-[#06B6D4]" />
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-white">Conexión Firebase pendiente</h3>
          <p className="text-xs text-[#9490A8]">Misma base de datos con nombre que tu app Android</p>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-[#9490A8]">
        Esta PWA está lista para sincronizarse en vivo con tus salas de Android usando Google Sign-In y Firestore con{' '}
        <span className="text-white font-medium">Database ID con nombre</span> (sin usar <code className="font-mono">(default)</code>).
      </p>

      <div className="mt-4 rounded-xl border border-[#262238] bg-[#0B0A10] p-3.5 font-mono text-[11px] leading-relaxed text-[#9490A8] overflow-x-auto">
        <div className="text-[#06B6D4]">// src/firebase.ts</div>
        <div>export const firebaseConfig = &#123; apiKey, authDomain, projectId, ... &#125;;</div>
        <div className="text-[#9D6BFF]">export const FIRESTORE_DATABASE_ID = &apos;tu-db-con-nombre&apos;;</div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#9490A8]">
        <span className="inline-flex items-center gap-1.5">
          <ExternalLink size={13} className="text-[#9D6BFF]" />
          Autoriza tu dominio web en Firebase Authentication → Authorized domains.
        </span>
      </div>
    </div>
  );
};
