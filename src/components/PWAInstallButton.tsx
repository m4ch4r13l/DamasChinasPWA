import React, { useState } from 'react';
import { Download, Share, X, PlusSquare } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'inline-flex w-full lg:w-auto items-center justify-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:border-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-bright px-4 py-2.5 text-sm font-semibold text-accent-fg transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download size={compact ? 14 : 16} />
        <span>Instalar app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:border-secondary transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-elevated hover:border-secondary px-4 py-2.5 text-sm font-medium text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Share size={compact ? 14 : 16} />
          <span>Instalar en iPhone</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 animate-fade-in-up pb-safe theme-shadow">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">Instalar en iPhone o iPad</h3>
                  <p className="mt-1 text-xs text-muted">
                    Agrégala a la pantalla de inicio para jugar a pantalla completa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1.5 text-muted hover:bg-deep hover:text-ink cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>
              <ol className="mt-5 space-y-3 text-sm text-ink">
                <li className="flex items-center gap-3 rounded-xl border border-line-subtle bg-deep p-3">
                  <Share size={18} className="shrink-0 text-secondary" />
                  <span>1. Toca el botón <strong>Compartir</strong> en Safari.</span>
                </li>
                <li className="flex items-center gap-3 rounded-xl border border-line-subtle bg-deep p-3">
                  <PlusSquare size={18} className="shrink-0 text-accent-bright" />
                  <span>2. Elige <strong>Agregar a inicio</strong>.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-accent hover:bg-accent-bright py-2.5 text-sm font-semibold text-accent-fg transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (compact) return null;

  return (
    <p className="text-xs text-muted">
      Para instalar en Android o PC, abre el menú del navegador y elige Instalar aplicación.
    </p>
  );
};
