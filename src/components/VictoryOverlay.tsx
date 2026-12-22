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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#342F4C] bg-[#161421] p-6 animate-elo-pop">
        <div className="flex flex-col items-center text-center">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#342F4C]"
            style={{ backgroundColor: '#1F1C2E' }}
          >
            <Trophy size={32} style={{ color: isCurrentUserWinner ? '#F5B942' : cornerCol.glow }} />
          </div>

          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white">
            ¡Victoria!
          </h2>
          <p className="mt-1.5 text-sm text-[#9490A8]">
            <span className="font-semibold text-white">{winnerName}</span>
            <span aria-hidden="true"> · </span>
            <span style={{ color: cornerCol.glow }}>{cornerCol.name}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono-num">{moveCount} mov.</span>
          </p>
        </div>

        {/* Animated Elo delta card for ranked public online rooms */}
        {eloResult && rankAfter && (
          <div className="mt-5 rounded-xl border border-[#342F4C] bg-[#1D1A2B] p-4">
            <div className="flex items-center justify-between text-xs text-[#9490A8]">
              <span>{eloResult.modeGroup === 'arcane' ? 'Elo Arcano' : 'Elo Clásico / Tiempo'}</span>
              <span className="font-medium" style={{ color: rankAfter.color }}>
                {rankAfter.name}
              </span>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono-num text-3xl font-bold text-white">{displayElo}</span>
                <span className="font-mono-num text-xs text-[#9490A8]">
                  antes {eloResult.beforeElo}
                </span>
              </div>
              <span
                className="font-mono-num text-lg font-bold"
                style={{
                  color:
                    eloResult.delta > 0
                      ? '#10B981'
                      : eloResult.delta < 0
                        ? '#EF4444'
                        : '#9490A8',
                }}
              >
                {eloResult.delta > 0 ? `+${eloResult.delta}` : eloResult.delta}
              </span>
            </div>

            {eloResult.protectedByEarlyAbandon && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#262238] bg-[#161421] px-3 py-2 text-xs text-[#06B6D4]">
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
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>Jugar revancha</span>
          </button>

          {isOnline && (
            <button
              type="button"
              onClick={onCreateNewRoom}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#342F4C] bg-[#1D1A2B] hover:border-[#9D6BFF] py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <PlusCircle size={16} />
              <span>Crear nueva sala</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExit}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-[#9490A8] hover:text-white transition-colors cursor-pointer"
          >
            <Home size={15} />
            <span>Volver al inicio</span>
          </button>
        </div>
      </div>
    </div>
  );
};
