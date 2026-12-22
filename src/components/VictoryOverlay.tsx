import React, { useEffect, useState } from 'react';
import { Trophy, RotateCcw, PlusCircle, ShieldCheck, Home } from 'lucide-react';
import { CORNER_COLORS, getEloRank } from '../game/constants';
import type { CornerId, EloSettlementResult } from '../types/game';

interface VictoryOverlayProps {
  winnerName: string;
  winnerCornerId: CornerId;
  isCurrentUserWinner: boolean;
  isOnline: boolean;
  moveCount: number;
  eloResult: EloSettlementResult | null;
  onRematch: () => void;
  onCreateNewRoom: () => void;
  onExit: () => void;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  winnerName,
  winnerCornerId,
  isCurrentUserWinner,
  isOnline,
  moveCount,
  eloResult,
  onRematch,
  onCreateNewRoom,
  onExit,
}) => {
  const [displayElo, setDisplayElo] = useState(eloResult?.beforeElo ?? 0);

  useEffect(() => {
    if (!eloResult) return;
    const start = eloResult.beforeElo;
    const end = eloResult.afterElo;
    if (start === end) {
      setDisplayElo(end);
      return;
    }
    const duration = 680;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayElo(Math.round(start + (end - start) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [eloResult]);

  const cornerCol = CORNER_COLORS[winnerCornerId];
  const rankAfter = eloResult ? getEloRank(eloResult.afterElo) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 animate-elo-pop theme-shadow">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-deep">
            <Trophy size={32} style={{ color: isCurrentUserWinner ? '#F5B942' : cornerCol.primary }} />
          </div>

          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink">
            ¡Victoria!
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            <span className="font-semibold text-ink">{winnerName}</span>
            <span aria-hidden="true"> · </span>
            <span style={{ color: cornerCol.primary }} className="font-semibold">{cornerCol.name}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono-num">{moveCount} mov.</span>
          </p>
        </div>

        {/* Animated Elo delta card for ranked public online rooms */}
        {eloResult && rankAfter && (
          <div className="mt-5 rounded-xl border border-line bg-elevated p-4">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>{eloResult.modeGroup === 'arcane' ? 'Elo Arcano' : 'Elo Clásico / Tiempo'}</span>
              <span className="font-semibold" style={{ color: rankAfter.color }}>
                {rankAfter.name}
              </span>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono-num text-3xl font-bold text-ink">{displayElo}</span>
                <span className="font-mono-num text-xs text-muted">
                  antes {eloResult.beforeElo}
                </span>
              </div>
              <span
                className="font-mono-num text-lg font-bold"
                style={{
                  color:
                    eloResult.delta > 0
                      ? 'var(--color-success)'
                      : eloResult.delta < 0
                        ? 'var(--color-error)'
                        : 'var(--text-secondary)',
                }}
              >
                {eloResult.delta > 0 ? `+${eloResult.delta}` : eloResult.delta}
              </span>
            </div>

            {eloResult.protectedByEarlyAbandon && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-line-subtle bg-surface px-3 py-2 text-xs text-secondary">
                <ShieldCheck size={14} className="shrink-0" />
                <span>Protección por abandono temprano aplicada (sin pérdida de Elo).</span>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRematch}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-bright py-3 text-sm font-semibold text-accent-fg accent-shadow transition-colors cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>Jugar revancha</span>
          </button>

          {isOnline && (
            <button
              type="button"
              onClick={onCreateNewRoom}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-elevated hover:border-accent-bright py-3 text-sm font-semibold text-ink transition-colors cursor-pointer"
            >
              <PlusCircle size={16} />
              <span>Crear nueva sala</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExit}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-muted hover:text-ink transition-colors cursor-pointer"
          >
            <Home size={15} />
            <span>Volver al inicio</span>
          </button>
        </div>
      </div>
    </div>
  );
};
