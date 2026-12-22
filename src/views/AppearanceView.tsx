import React, { useState } from 'react';
import { Check, Volume2, VolumeX, Smartphone, Sparkles, Palette } from 'lucide-react';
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
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pb-28 lg:pb-10 pt-5 sm:pt-7 lg:pt-8 space-y-5">
      <header>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink">Apariencia</h1>
        <p className="mt-1 text-sm text-muted">
          Personaliza el tema de la app, los 15 tableros y las 15 fichas sincronizados con tu app de Android.
        </p>
      </header>

      {/* Real UI Theme Picker — live preview cards */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-4 theme-shadow">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-deep text-accent-bright">
            <Palette size={18} />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Tema de la interfaz</h2>
            <p className="text-xs text-muted">
              Cambia al instante los fondos, tarjetas, botones y acentos de toda la aplicación.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {UI_THEMES.map((t) => {
            const active = profile.uiTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onUpdate({ uiTheme: t.id as UiThemeId })}
                className={`group flex flex-col gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-accent ring-2 ring-accent/35 bg-deep'
                    : 'border-line-subtle bg-elevated hover:border-line'
                }`}
              >
                {/* Mini live UI mockup swatch */}
                <div
                  className="relative h-16 w-full overflow-hidden rounded-xl border p-2 flex flex-col justify-between"
                  style={{ backgroundColor: t.bg, borderColor: t.border }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="h-2 w-8 rounded-full opacity-90"
                      style={{ backgroundColor: t.surface }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: t.secondary }}
                    />
                  </div>
                  <div
                    className="h-5 w-full rounded-md border flex items-center justify-between px-1.5"
                    style={{ backgroundColor: t.surface, borderColor: t.border }}
                  >
                    <span
                      className="h-1.5 w-7 rounded-full opacity-35"
                      style={{ backgroundColor: t.accent }}
                    />
                    <span
                      className="h-2.5 w-6 rounded-sm"
                      style={{ backgroundColor: t.accent }}
                    />
                  </div>
                  {active && (
                    <span
                      className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full shadow"
                      style={{ backgroundColor: t.accent, color: t.id === 'classic_gold' || t.id === 'forest_emerald' ? '#0B0A10' : '#FFFFFF' }}
                    >
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5 px-0.5">
                  <span className="text-xs font-semibold text-ink truncate">{t.label}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: t.accent }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: t.secondary }}
                    />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Board Themes — 4 exact Android categories */}
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-5 theme-shadow">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">Tableros</h2>
          <p className="text-xs text-muted">Selecciona uno de los 15 tableros artesanales.</p>
        </div>

        {BOARD_CATEGORIES.map((category) => {
          const items = BOARD_THEME_SPECS.filter((t) => t.category === category);
          return (
            <div key={category}>
              <h3 className="text-xs font-semibold text-muted mb-2.5">
                {category} <span className="font-mono-num">({items.length})</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {items.map((theme) => {
                  const selected = activeBoardId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => onUpdate({ boardTheme: theme.id })}
                      className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all cursor-pointer ${
                        selected
                          ? 'border-accent bg-deep ring-1 ring-accent/35'
                          : 'border-line-subtle bg-elevated hover:border-line'
                      }`}
                    >
                      <BoardThemePreview theme={theme} size={62} />
                      <span className="text-xs font-semibold text-ink leading-tight truncate max-w-full">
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
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-5 theme-shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Fichas</h2>
            <p className="text-xs text-muted">15 estilos procedurales sincronizados con Android.</p>
          </div>

          <div className="flex items-center gap-1.5" aria-label="Color de vista previa">
            {([0, 1, 2, 3, 4, 5] as CornerId[]).map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => setPreviewCorner(cid)}
                className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer ${
                  previewCorner === cid ? 'scale-110 border-ink' : 'border-transparent opacity-75 hover:opacity-100'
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
              <h3 className="text-xs font-semibold text-muted mb-2.5">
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
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                        selected
                          ? 'border-accent bg-deep ring-1 ring-accent/35'
                          : 'border-line-subtle bg-elevated hover:border-line'
                      }`}
                    >
                      <PiecePreview styleId={piece.id} cornerId={previewCorner} size={46} />
                      <span className="text-xs font-semibold text-ink truncate max-w-full">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sound, vibration, animations */}
        <section className="lg:col-span-7 rounded-2xl border border-line bg-surface p-5 space-y-4 theme-shadow">
          <h2 className="font-display text-base font-bold text-ink">Audio y movimiento</h2>

          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm text-ink">
              {profile.soundEnabled ? (
                <Volume2 size={16} className="text-accent-bright" />
              ) : (
                <VolumeX size={16} className="text-muted" />
              )}
              Sonidos
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ soundEnabled: !profile.soundEnabled })}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                profile.soundEnabled
                  ? 'border-accent bg-accent text-accent-fg'
                  : 'border-line bg-elevated text-muted'
              }`}
            >
              {profile.soundEnabled ? 'Activo' : 'Silencio'}
            </button>
          </div>

          {profile.soundEnabled && (
            <div>
              <div className="flex justify-between text-xs text-muted mb-1.5">
                <span>Volumen</span>
                <span className="font-mono-num">{profile.soundVolumePercent}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={profile.soundVolumePercent}
                onChange={(e) => onUpdate({ soundVolumePercent: Number(e.target.value) })}
                className="w-full"
                style={{ accentColor: 'var(--accent-primary)' }}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-3">
            <span className="inline-flex items-center gap-2 text-sm text-ink">
              <Smartphone size={16} className="text-secondary" />
              Vibración háptica
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ vibrationEnabled: !profile.vibrationEnabled })}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                profile.vibrationEnabled
                  ? 'border-secondary bg-secondary text-secondary-fg'
                  : 'border-line bg-elevated text-muted'
              }`}
            >
              {profile.vibrationEnabled ? 'Activa' : 'Inactiva'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-3">
            <span className="inline-flex items-center gap-2 text-sm text-ink">
              <Sparkles size={16} className="text-accent-bright" />
              Animaciones
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ animationsEnabled: !profile.animationsEnabled })}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                profile.animationsEnabled
                  ? 'border-accent bg-accent text-accent-fg'
                  : 'border-line bg-elevated text-muted'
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
                      ? 'border-accent bg-deep text-ink'
                      : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* PWA install section */}
        <section className="lg:col-span-5 rounded-2xl border border-line bg-surface p-5 flex flex-col justify-between gap-4 theme-shadow">
          <div>
            <h2 className="font-display text-base font-bold text-ink">Instalar Damas Arcanas</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Úsala como app nativa en pantalla completa desde iPhone (Safari), Android o escritorio.
            </p>
          </div>
          <PWAInstallButton />
        </section>
      </div>
    </div>
  );
};
