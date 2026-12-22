import React, { useState } from 'react';
import { ArrowRight, Globe, Users, Bot, Sparkles, Timer, CircleDot, ChevronRight } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { getEloRank } from '../game/constants';
import type { CpuDifficulty, GameMode, LocalGameConfig, UserProfile } from '../types/game';

interface HomeViewProps {
  profile: UserProfile;
  isSignedIn: boolean;
  onEnterOnline: () => void;
  onStartLocalGame: (config: LocalGameConfig) => void;
  onOpenProfile: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isSignedIn,
  onEnterOnline,
  onStartLocalGame,
  onOpenProfile,
}) => {
  const [showLocalSetup, setShowLocalSetup] = useState(false);
  const [localKind, setLocalKind] = useState<'cpu' | 'local'>('cpu');
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4 | 5 | 6>(2);
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>(profile.cpuDifficulty);
  const [turnTimer, setTurnTimer] = useState<0 | 60>(0);
  const [blitzSeconds, setBlitzSeconds] = useState<10 | 20 | 30>(20);

  const classicRank = getEloRank(profile.eloClassic);
  const arcaneRank = getEloRank(profile.eloArcane);

  const handleLaunchLocal = () => {
    onStartLocalGame({
      mode: localKind,
      gameMode,
      playerCount,
      humanCount: localKind === 'cpu' ? 1 : playerCount,
      cpuDifficulty,
      turnTimer: gameMode === 'blitz' ? 0 : turnTimer,
      blitzSeconds,
    });
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pb-28 lg:pb-10 pt-5 sm:pt-7 lg:pt-8">
      {/* Compact Header (brand shown on mobile only; desktop already has left sidebar brand) */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 lg:hidden">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface">
            <svg viewBox="0 0 36 36" className="h-6 w-6" aria-hidden="true">
              <polygon
                points="18,4 30,25 6,25"
                fill="none"
                stroke="var(--accent-bright)"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <polygon
                points="18,32 30,11 6,11"
                fill="none"
                stroke="var(--accent-secondary)"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <circle cx="18" cy="18" r="3.6" fill="var(--text-primary)" opacity="0.92" />
            </svg>
          </div>
          <h1 className="font-display text-xl font-extrabold tracking-tight text-ink truncate">
            Damas Arcanas
          </h1>
        </div>

        <div className="hidden lg:block min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
            Inicio
          </h1>
          <p className="text-xs text-muted">Bienvenido, {profile.displayName}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="lg:hidden">
            <PWAInstallButton compact />
          </div>
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2.5 rounded-xl border border-line bg-surface hover:border-accent px-3 py-2 transition-colors cursor-pointer theme-shadow"
          >
            <AvatarIcon avatarId={profile.avatarId} size={18} className="text-accent-bright" />
            <span className="hidden sm:inline text-sm font-medium text-ink max-w-[140px] truncate">
              {profile.displayName}
            </span>
          </button>
        </div>
      </header>

      {/* Hero summary strip */}
      <section className="mt-5 sm:mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 theme-shadow">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8">
            <h2 className="font-display text-2xl sm:text-3xl xl:text-4xl font-extrabold tracking-tight text-ink text-balance">
              Damas Chinas estratégicas en vivo entre Android, iPhone y PC
            </h2>
            <p className="mt-2.5 max-w-2xl text-sm sm:text-base leading-relaxed text-muted">
              Tablero canónico de 121 casillas con saltos múltiples, modo Relámpago con reloj personal y modo Arcano con runas mágicas.
            </p>
          </div>
          <div className="lg:col-span-4 grid grid-cols-2 gap-4 border-t lg:border-t-0 lg:border-l border-line-subtle pt-4 lg:pt-0 lg:pl-6">
            <div className="rounded-xl bg-elevated/70 p-3.5 border border-line-subtle">
              <p className="text-[11px] font-medium text-muted">Clásico / Tiempo</p>
              <p className="mt-1 font-mono-num text-2xl font-bold text-ink">{profile.eloClassic}</p>
              <p className="mt-0.5 text-xs font-semibold" style={{ color: classicRank.color }}>
                {classicRank.name}
              </p>
            </div>
            <div className="rounded-xl bg-elevated/70 p-3.5 border border-line-subtle">
              <p className="text-[11px] font-medium text-muted">Arcano</p>
              <p className="mt-1 font-mono-num text-2xl font-bold text-ink">{profile.eloArcane}</p>
              <p className="mt-0.5 text-xs font-semibold" style={{ color: arcaneRank.color }}>
                {arcaneRank.name}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Action Cards */}
      <section className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onEnterOnline}
          className="group flex flex-col justify-between text-left rounded-2xl border border-line bg-surface hover:border-accent p-5 sm:p-6 transition-all cursor-pointer theme-shadow"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-deep">
                <Globe size={22} className="text-accent-bright" />
              </div>
              <span className="text-xs font-medium text-muted">
                {isSignedIn ? 'Google conectado' : 'Requiere Google'}
              </span>
            </div>
            <h3 className="mt-4 font-display text-xl font-bold text-ink">Sala Online</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Juega partidas públicas clasificatorias por Elo o privadas por código de 6 caracteres con amigos en Android o navegador.
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-line-subtle pt-4">
            <span className="text-sm font-semibold text-accent-bright group-hover:underline">
              Entrar
            </span>
            <ArrowRight size={18} className="text-accent-bright transition-transform group-hover:translate-x-1" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowLocalSetup((v) => !v)}
          className="group flex flex-col justify-between text-left rounded-2xl border border-line bg-surface hover:border-secondary p-5 sm:p-6 transition-all cursor-pointer theme-shadow"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-deep">
                <Users size={22} className="text-secondary" />
              </div>
              <span className="text-xs font-medium text-muted">Funciona sin conexión</span>
            </div>
            <h3 className="mt-4 font-display text-xl font-bold text-ink">Mesa Local / vs CPU</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Partida en el mismo dispositivo de 2 a 6 jugadores o entrena contra bots en dificultad fácil, media o difícil.
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-line-subtle pt-4">
            <span className="text-sm font-semibold text-secondary group-hover:underline">
              {showLocalSetup ? 'Ocultar ajustes' : 'Configurar partida'}
            </span>
            <ChevronRight
              size={18}
              className={`text-secondary transition-transform ${showLocalSetup ? 'rotate-90' : ''}`}
            />
          </div>
        </button>
      </section>

      {/* Expandable Local / vs CPU Setup Panel */}
      {showLocalSetup && (
        <section className="mt-4 rounded-2xl border border-line bg-surface p-5 sm:p-6 animate-fade-in-up theme-shadow">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
            <h3 className="font-display text-lg font-bold text-ink">Configurar Mesa Local / vs CPU</h3>
            <div className="inline-flex rounded-xl border border-line-subtle bg-elevated p-1">
              <button
                type="button"
                onClick={() => setLocalKind('cpu')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  localKind === 'cpu'
                    ? 'bg-accent text-accent-fg'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Bot size={14} />
                <span>vs CPU</span>
              </button>
              <button
                type="button"
                onClick={() => setLocalKind('local')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  localKind === 'local'
                    ? 'bg-secondary text-secondary-fg'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Users size={14} />
                <span>Mesa Local</span>
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Game mode */}
            <div>
              <label className="block text-xs font-medium text-muted mb-2">Modo de juego</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'classic', label: 'Clásico', icon: CircleDot },
                    { id: 'blitz', label: 'Relámpago', icon: Timer },
                    { id: 'arcane', label: 'Arcano', icon: Sparkles },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setGameMode(id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                      gameMode === id
                        ? 'border-accent bg-deep text-ink'
                        : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                    }`}
                  >
                    <Icon size={15} className={gameMode === id ? 'text-accent-bright' : ''} />
                    <span className="truncate max-w-full">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Player count */}
            <div>
              <label className="block text-xs font-medium text-muted mb-2">Jugadores</label>
              <div className="grid grid-cols-5 gap-1.5">
                {([2, 3, 4, 5, 6] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPlayerCount(n)}
                    className={`rounded-xl border py-2.5 font-mono-num text-sm font-bold transition-colors cursor-pointer ${
                      playerCount === n
                        ? 'border-secondary bg-deep text-ink'
                        : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty or Timer */}
            {localKind === 'cpu' ? (
              <div>
                <label className="block text-xs font-medium text-muted mb-2">Dificultad CPU</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'easy', label: 'Fácil' },
                      { id: 'medium', label: 'Media' },
                      { id: 'hard', label: 'Difícil' },
                    ] as const
                  ).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCpuDifficulty(id)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        cpuDifficulty === id
                          ? 'border-accent bg-deep text-ink'
                          : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : gameMode === 'blitz' ? (
              <div>
                <label className="block text-xs font-medium text-muted mb-2">Reloj personal</label>
                <div className="grid grid-cols-3 gap-2">
                  {([10, 20, 30] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setBlitzSeconds(sec)}
                      className={`rounded-xl border py-2.5 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                        blitzSeconds === sec
                          ? 'border-secondary bg-deep text-ink'
                          : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-muted mb-2">Tiempo por turno</label>
                <div className="grid grid-cols-2 gap-2">
                  {([0, 60] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTurnTimer(t)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        turnTimer === t
                          ? 'border-accent bg-deep text-ink'
                          : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                      }`}
                    >
                      {t === 0 ? 'Sin límite' : '60 seg'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {localKind === 'cpu' && gameMode === 'blitz' && (
            <div className="mt-4">
              <label className="block text-xs font-medium text-muted mb-2">Reloj personal (Relámpago)</label>
              <div className="inline-grid grid-cols-3 gap-2 w-full sm:w-auto">
                {([10, 20, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setBlitzSeconds(sec)}
                    className={`rounded-xl border px-5 py-2.5 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                      blitzSeconds === sec
                        ? 'border-secondary bg-deep text-ink'
                        : 'border-line-subtle bg-elevated text-muted hover:text-ink'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-line-subtle pt-4">
            <button
              type="button"
              onClick={() => setShowLocalSetup(false)}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-muted hover:text-ink cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleLaunchLocal}
              className="rounded-xl bg-accent hover:bg-accent-bright px-6 py-2.5 text-sm font-semibold text-accent-fg accent-shadow transition-colors cursor-pointer"
            >
              Empezar partida
            </button>
          </div>
        </section>
      )}

      {/* Mode reference row */}
      <section className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-line-subtle bg-surface/80 p-4">
          <h4 className="font-display text-sm font-bold text-ink">Clásico</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Lleva tus 10 fichas a la punta opuesta encadenando saltos simples o múltiples.
          </p>
        </div>
        <div className="rounded-2xl border border-line-subtle bg-surface/80 p-4">
          <h4 className="font-display text-sm font-bold text-ink">Relámpago</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Reloj de 10, 20 o 30 s. Gana +5 s por cada salto que acerque a la meta (máx. +15 s).
          </p>
        </div>
        <div className="rounded-2xl border border-line-subtle bg-surface/80 p-4">
          <h4 className="font-display text-sm font-bold text-ink">Arcano</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Runas en el centro con 8 poderes: hielo, muro, escudo, fantasma, doble paso y más.
          </p>
        </div>
      </section>
    </div>
  );
};
