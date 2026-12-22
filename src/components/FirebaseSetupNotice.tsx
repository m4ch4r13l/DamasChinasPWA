import React from 'react';
import { Database, ExternalLink } from 'lucide-react';

interface FirebaseSetupNoticeProps {
  compact?: boolean;
}

export const FirebaseSetupNotice: React.FC<FirebaseSetupNoticeProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="rounded-xl border border-line bg-elevated p-4">
        <div className="flex items-start gap-3">
          <Database size={18} className="mt-0.5 shrink-0 text-secondary" />
          <div className="text-xs leading-relaxed text-muted">
            <p className="font-semibold text-ink">Falta conectar tu proyecto Firebase</p>
            <p className="mt-1">
              Pega <code className="font-mono text-accent-bright">firebaseConfig</code> y tu{' '}
              <code className="font-mono text-secondary">FIRESTORE_DATABASE_ID</code> con nombre en{' '}
              <code className="font-mono text-ink">src/firebase.ts</code> para activar las salas en vivo con Android.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 theme-shadow">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-deep">
          <Database size={20} className="text-secondary" />
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-ink">Conexión Firebase pendiente</h3>
          <p className="text-xs text-muted">Misma base de datos con nombre que tu app Android</p>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted">
        Esta PWA está lista para sincronizarse en vivo con tus salas de Android usando Google Sign-In y Firestore con{' '}
        <span className="text-ink font-medium">Database ID con nombre</span> (sin usar <code className="font-mono">(default)</code>).
      </p>

      <div className="mt-4 rounded-xl border border-line-subtle bg-app p-3.5 font-mono text-[11px] leading-relaxed text-muted overflow-x-auto">
        <div className="text-secondary">// src/firebase.ts</div>
        <div>export const firebaseConfig = &#123; apiKey, authDomain, projectId, ... &#125;;</div>
        <div className="text-accent-bright">export const FIRESTORE_DATABASE_ID = &apos;tu-db-con-nombre&apos;;</div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <ExternalLink size={13} className="text-accent-bright" />
          Autoriza tu dominio web en Firebase Authentication → Authorized domains.
        </span>
      </div>
    </div>
  );
};
