import React, { useState } from 'react';
import { Volume2, VolumeX, Smartphone, Sparkles } from 'lucide-react';
import { BoardThemePreview } from '../components/BoardThemePreview';
import { PiecePreview } from '../components/PiecePreview';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  BOARD_CATEGORIES,
  BOARD_THEME_SPECS,
  resolveBoardThemeId,
} from '../game/boardThemes';
import { CORNER_COLORS, UI_THEMES } from '../game/constants';
import {
  PIECE_CATEGORIES,
  PIECE_STYLE_SPECS,
  resolvePieceStyleId,
} from '../game/pieceRenderer';
import type {
  AnimationSpeed,
  CornerId,
  UiThemeId,
  UserProfile,
} from '../types/game';

interface AppearanceViewProps {
  profile: UserProfile;
  onUpdate: (partial: Partial<UserProfile>) => void;
}

export const AppearanceView: React.FC<AppearanceViewProps> = ({ profile, onUpdate }) => {
  const [previewCorner, setPreviewCorner] = useState<CornerId>(1);
  const activeBoardId = resolveBoardThemeId(profile.boardTheme);
  const activePieceId = resolvePieceStyleId(profile.pieceStyle);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 pb-28 pt-6 space-y-5">
      <header>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">Apariencia</h1>
        <p className="mt-1 text-sm text-[#9490A8]">
          15 tableros y 15 fichas idénticos a tu app de Android. Los cambios se guardan al instante en tu cuenta.
        </p>
      </header>

      {/* Board Themes — 4 exact Android categories */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold text-white">Tableros</h2>
          <p className="text-xs text-[#9490A8]">Selecciona uno de los 15 tableros artesanales.</p>
        </div>

        {BOARD_CATEGORIES.map((category) => {
          const items = BOARD_THEME_SPECS.filter((t) => t.category === category);
          return (
            <div key={category}>
              <h3 className="text-xs font-semibold text-[#9490A8] mb-2.5">
                {category} <span className="font-mono-num">({items.length})</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {items.map((theme) => {
                  const selected = activeBoardId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => onUpdate({ boardTheme: theme.id })}
                      className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#7C3AED] bg-[#1F1C2E]'
                          : 'border-[#262238] bg-[#0B0A10] hover:border-[#342F4C]'
                      }`}
                    >
                      <BoardThemePreview theme={theme} size={62} />
                      <span className="text-xs font-semibold text-white leading-tight truncate max-w-full">
                        {theme.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* Piece Styles — 2 exact Android categories */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Fichas</h2>
            <p className="text-xs text-[#9490A8]">15 estilos procedurales sincronizados con Android.</p>
          </div>

          <div className="flex items-center gap-1.5" aria-label="Color de vista previa">
            {([0, 1, 2, 3, 4, 5] as CornerId[]).map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => setPreviewCorner(cid)}
                className={`h-6 w-6 rounded-full border transition-transform cursor-pointer ${
                  previewCorner === cid ? 'scale-110 border-white' : 'border-transparent opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: CORNER_COLORS[cid].primary }}
                aria-label={`Ver en ${CORNER_COLORS[cid].name}`}
                title={CORNER_COLORS[cid].name}
              />
            ))}
          </div>
        </div>

        {PIECE_CATEGORIES.map((category) => {
          const items = PIECE_STYLE_SPECS.filter((p) => p.category === category);
          return (
            <div key={category}>
              <h3 className="text-xs font-semibold text-[#9490A8] mb-2.5">
                {category} <span className="font-mono-num">({items.length})</span>
              </h3>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {items.map((piece) => {
                  const selected = activePieceId === piece.id;
                  return (
                    <button
                      key={piece.id}
                      type="button"
                      onClick={() => onUpdate({ pieceStyle: piece.id })}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#7C3AED] bg-[#1F1C2E]'
                          : 'border-[#262238] bg-[#0B0A10] hover:border-[#342F4C]'
                      }`}
                    >
                      <PiecePreview styleId={piece.id} cornerId={previewCorner} size={46} />
                      <span className="text-xs font-semibold text-white truncate max-w-full">
                        {piece.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* UI accent */}
        <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
          <h2 className="font-display text-base font-bold text-white">Acento de interfaz</h2>
          <div className="mt-3 space-y-2">
            {UI_THEMES.map((t) => {
              const active = profile.uiTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdate({ uiTheme: t.id as UiThemeId })}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#7C3AED] bg-[#1F1C2E]'
                      : 'border-[#262238] bg-[#0B0A10] hover:border-[#342F4C]'
                  }`}
                >
                  <span className="text-sm font-medium text-white">{t.label}</span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-4 w-4 rounded-full" style={{ backgroundColor: t.accent }} />
                    <span className="h-4 w-4 rounded-full" style={{ backgroundColor: t.secondary }} />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Sound, vibration, animations */}
        <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-white">Audio y movimiento</h2>

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm text-white">
              {profile.soundEnabled ? (
                <Volume2 size={16} className="text-[#9D6BFF]" />
              ) : (
                <VolumeX size={16} className="text-[#9490A8]" />
              )}
              Sonidos
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ soundEnabled: !profile.soundEnabled })}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                profile.soundEnabled
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                  : 'border-[#342F4C] bg-[#0B0A10] text-[#9490A8]'
              }`}
            >
              {profile.soundEnabled ? 'Activo' : 'Silencio'}
            </button>
          </div>

          {profile.soundEnabled && (
            <div>
              <div className="flex justify-between text-xs text-[#9490A8] mb-1.5">
                <span>Volumen</span>
                <span className="font-mono-num">{profile.soundVolumePercent}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={profile.soundVolumePercent}
                onChange={(e) => onUpdate({ soundVolumePercent: Number(e.target.value) })}
                className="w-full accent-[#7C3AED]"
              />
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[#262238] pt-3">
            <span className="inline-flex items-center gap-2 text-sm text-white">
              <Smartphone size={16} className="text-[#06B6D4]" />
              Vibración háptica
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ vibrationEnabled: !profile.vibrationEnabled })}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                profile.vibrationEnabled
                  ? 'border-[#06B6D4] bg-[#06B6D4] text-[#0B0A10]'
                  : 'border-[#342F4C] bg-[#0B0A10] text-[#9490A8]'
              }`}
            >
              {profile.vibrationEnabled ? 'Activa' : 'Inactiva'}
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[#262238] pt-3">
            <span className="inline-flex items-center gap-2 text-sm text-white">
              <Sparkles size={16} className="text-[#9D6BFF]" />
              Animaciones
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ animationsEnabled: !profile.animationsEnabled })}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                profile.animationsEnabled
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                  : 'border-[#342F4C] bg-[#0B0A10] text-[#9490A8]'
              }`}
            >
              {profile.animationsEnabled ? 'Activas' : 'Desactivadas'}
            </button>
          </div>

          {profile.animationsEnabled && (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'slow', label: 'Lenta' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'fast', label: 'Rápida' },
                ] as const
              ).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdate({ animationSpeed: id as AnimationSpeed })}
                  className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                    profile.animationSpeed === id
                      ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                      : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* PWA install section */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-white">Instalar Damas Arcanas</h2>
          <p className="mt-0.5 text-xs text-[#9490A8]">
            Úsala como app nativa en pantalla completa desde iPhone (Safari), Android o PC.
          </p>
        </div>
        <PWAInstallButton />
      </section>
    </div>
  );
};
