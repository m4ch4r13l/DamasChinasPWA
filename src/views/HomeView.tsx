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
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 pb-28 pt-5 sm:pt-8">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#342F4C] bg-[#161421]">
            <svg viewBox="0 0 36 36" className="h-6 w-6" aria-hidden="true">
              <polygon points="18,4 30,25 6,25" fill="none" stroke="#9D6BFF" strokeWidth="2.4" strokeLinejoin="round" />
              <polygon points="18,32 30,11 6,11" fill="none" stroke="#06B6D4" strokeWidth="2.4" strokeLinejoin="round" />
              <circle cx="18" cy="18" r="3.6" fill="#FFFFFF" opacity="0.9" />
            </svg>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
            Damas Arcanas
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2.5 rounded-xl border border-[#342F4C] bg-[#161421] hover:border-[#7C3AED] px-3 py-2 transition-colors cursor-pointer"
          >
            <AvatarIcon avatarId={profile.avatarId} size={18} className="text-[#9D6BFF]" />
            <span className="hidden sm:inline text-sm font-medium text-white max-w-[120px] truncate">
              {profile.displayName}
            </span>
          </button>
        </div>
      </header>

      {/* Hero summary strip */}
      <section className="mt-6 sm:mt-8 rounded-2xl border border-[#342F4C] bg-[#161421] p-5 sm:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8">
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
              Damas Chinas estratégicas en vivo entre Android, iPhone y PC
            </h2>
            <p className="mt-2.5 max-w-2xl text-sm sm:text-base leading-relaxed text-[#9490A8]">
              Tablero canónico de 121 casillas con saltos múltiples, modo Blitz con reloj personal y modo Arcano con runas mágicas.
            </p>
          </div>
          <div className="lg:col-span-4 grid grid-cols-2 gap-3 border-t lg:border-t-0 lg:border-l border-[#262238] pt-4 lg:pt-0 lg:pl-6">
            <div>
              <p className="text-xs text-[#9490A8]">Clásico / Tiempo</p>
              <p className="mt-1 font-mono-num text-2xl font-bold text-white">{profile.eloClassic}</p>
              <p className="mt-0.5 text-xs font-medium" style={{ color: classicRank.color }}>
                {classicRank.name}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#9490A8]">Arcano</p>
              <p className="mt-1 font-mono-num text-2xl font-bold text-white">{profile.eloArcane}</p>
              <p className="mt-0.5 text-xs font-medium" style={{ color: arcaneRank.color }}>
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
          className="group flex flex-col justify-between text-left rounded-2xl border border-[#342F4C] bg-[#161421] hover:border-[#7C3AED] p-5 sm:p-6 transition-colors cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#342F4C] bg-[#1F1C2E]">
                <Globe size={22} className="text-[#9D6BFF]" />
              </div>
              <span className="text-xs text-[#9490A8]">
                {isSignedIn ? 'Google conectado' : 'Requiere Google'}
              </span>
            </div>
            <h3 className="mt-4 font-display text-xl font-bold text-white">Sala Online</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9490A8]">
              Juega partidas públicas clasificatorias por Elo o privadas por código de 6 caracteres con amigos en Android o navegador.
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#262238] pt-4">
            <span className="text-sm font-semibold text-[#9D6BFF] group-hover:text-white transition-colors">
              Entrar →
            </span>
            <ArrowRight size={18} className="text-[#9D6BFF] transition-transform group-hover:translate-x-1" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowLocalSetup((v) => !v)}
          className="group flex flex-col justify-between text-left rounded-2xl border border-[#342F4C] bg-[#161421] hover:border-[#06B6D4] p-5 sm:p-6 transition-colors cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#342F4C] bg-[#1F1C2E]">
                <Users size={22} className="text-[#06B6D4]" />
              </div>
              <span className="text-xs text-[#9490A8]">Funciona sin conexión</span>
            </div>
            <h3 className="mt-4 font-display text-xl font-bold text-white">Mesa Local / vs CPU</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9490A8]">
              Partida en el mismo dispositivo de 2 a 6 jugadores o entrena contra bots en dificultad fácil, media o difícil.
            </p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#262238] pt-4">
            <span className="text-sm font-semibold text-[#06B6D4] group-hover:text-white transition-colors">
              {showLocalSetup ? 'Ocultar ajustes' : 'Configurar partida'}
            </span>
            <ChevronRight
              size={18}
              className={`text-[#06B6D4] transition-transform ${showLocalSetup ? 'rotate-90' : ''}`}
            />
          </div>
        </button>
      </section>

      {/* Expandable Local / vs CPU Setup Panel */}
      {showLocalSetup && (
        <section className="mt-4 rounded-2xl border border-[#342F4C] bg-[#161421] p-5 sm:p-6 animate-fade-in-up">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262238] pb-4">
            <h3 className="font-display text-lg font-bold text-white">Configurar Mesa Local / vs CPU</h3>
            <div className="inline-flex rounded-xl border border-[#262238] bg-[#0B0A10] p-1">
              <button
                type="button"
                onClick={() => setLocalKind('cpu')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  localKind === 'cpu' ? 'bg-[#7C3AED] text-white' : 'text-[#9490A8] hover:text-white'
                }`}
              >
                <Bot size={14} />
                <span>vs CPU</span>
              </button>
              <button
                type="button"
                onClick={() => setLocalKind('local')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  localKind === 'local' ? 'bg-[#06B6D4] text-[#0B0A10]' : 'text-[#9490A8] hover:text-white'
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
              <label className="block text-xs font-medium text-[#9490A8] mb-2">Modo de juego</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'classic', label: 'Clásico', icon: CircleDot },
                    { id: 'blitz', label: 'Blitz', icon: Timer },
                    { id: 'arcane', label: 'Arcano', icon: Sparkles },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setGameMode(id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                      gameMode === id
                        ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                        : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:text-white'
                    }`}
                  >
                    <Icon size={15} className={gameMode === id ? 'text-[#9D6BFF]' : ''} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Player count */}
            <div>
              <label className="block text-xs font-medium text-[#9490A8] mb-2">Jugadores</label>
              <div className="grid grid-cols-5 gap-1.5">
                {([2, 3, 4, 5, 6] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPlayerCount(n)}
                    className={`rounded-xl border py-2.5 font-mono-num text-sm font-bold transition-colors cursor-pointer ${
                      playerCount === n
                        ? 'border-[#06B6D4] bg-[#1F1C2E] text-white'
                        : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:text-white'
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
                <label className="block text-xs font-medium text-[#9490A8] mb-2">Dificultad CPU</label>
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
                          ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                          : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : gameMode === 'blitz' ? (
              <div>
                <label className="block text-xs font-medium text-[#9490A8] mb-2">Reloj Blitz</label>
                <div className="grid grid-cols-3 gap-2">
                  {([10, 20, 30] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setBlitzSeconds(sec)}
                      className={`rounded-xl border py-2.5 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                        blitzSeconds === sec
                          ? 'border-[#06B6D4] bg-[#1F1C2E] text-white'
                          : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#9490A8] mb-2">Tiempo por turno</label>
                <div className="grid grid-cols-2 gap-2">
                  {([0, 60] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTurnTimer(t)}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        turnTimer === t
                          ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                          : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:text-white'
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
              <label className="block text-xs font-medium text-[#9490A8] mb-2">Reloj Blitz personal</label>
              <div className="inline-grid grid-cols-3 gap-2 w-full sm:w-auto">
                {([10, 20, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setBlitzSeconds(sec)}
                    className={`rounded-xl border px-5 py-2.5 font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                      blitzSeconds === sec
                        ? 'border-[#06B6D4] bg-[#1F1C2E] text-white'
                        : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#262238] pt-4">
            <button
              type="button"
              onClick={() => setShowLocalSetup(false)}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-[#9490A8] hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleLaunchLocal}
              className="rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] px-6 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Empezar partida
            </button>
          </div>
        </section>
      )}

      {/* Mode reference row */}
      <section className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#262238] pt-6">
        <div>
          <h4 className="font-display text-sm font-bold text-white">Clásico</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#9490A8]">
            Lleva tus 10 fichas a la punta opuesta encadenando saltos simples o múltiples.
          </p>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold text-white">Blitz</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#9490A8]">
            Reloj de 10, 20 o 30 s. Gana +5 s por cada salto que acerque a la meta (máx. +15 s).
          </p>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold text-white">Arcano</h4>
          <p className="mt-1 text-xs leading-relaxed text-[#9490A8]">
            Runas en el centro con 8 poderes: hielo, muro, escudo, fantasma, doble paso y más.
          </p>
        </div>
      </section>
    </div>
  );
};
