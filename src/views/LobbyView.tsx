import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Check,
  CircleUser,
  Globe,
  Infinity as InfinityIcon,
  KeyRound,
  LayoutGrid,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Sparkles,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { FirebaseSetupNotice } from '../components/FirebaseSetupNotice';
import { RoomLinesPreview } from '../components/RoomLinesPreview';
import { CORNER_COLORS } from '../game/constants';
import {
  createOnlineRoom,
  getMyOnlineRooms,
  joinOnlineRoom,
  respondMatchInvite,
  subscribePublicRooms,
} from '../services/firebaseService';
import type {
  CornerId,
  CpuDifficulty,
  FriendshipDoc,
  GameMode,
  MatchInviteDoc,
  OnlineRoom,
  UserProfile,
} from '../types/game';

type LobbyTab = 'public' | 'create' | 'code' | 'friends';

interface LobbyViewProps {
  profile: UserProfile;
  isFirebaseConfigured: boolean;
  isSignedIn: boolean;
  friendships: FriendshipDoc[];
  incomingInvites: MatchInviteDoc[];
  onBack: () => void;
  onSignInRequest: () => void;
  onEnterRoom: (room: OnlineRoom) => void;
  onOpenSocial: () => void;
}

type SupportedPlayerCount = 2 | 3 | 4 | 6;

interface LinePreset {
  corners: CornerId[];
  label: string;
  dots: CornerId[][];
}

const LINE_PRESETS: Record<SupportedPlayerCount, LinePreset[]> = {
  2: [
    { corners: [0, 3], label: 'Rojo · Azul', dots: [[0, 3]] },
    { corners: [1, 4], label: 'Violeta · Ámbar', dots: [[1, 4]] },
    { corners: [2, 5], label: 'Verde · Turquesa', dots: [[2, 5]] },
  ],
  3: [
    { corners: [0, 2, 4], label: 'Rojo · Verde · Ámbar', dots: [[0, 2, 4]] },
    { corners: [1, 3, 5], label: 'Violeta · Azul · Turquesa', dots: [[1, 3, 5]] },
  ],
  4: [
    { corners: [0, 3, 1, 4], label: 'Rojo·Azul / Violeta·Ámbar', dots: [[0, 3], [1, 4]] },
    { corners: [0, 3, 2, 5], label: 'Rojo·Azul / Verde·Turquesa', dots: [[0, 3], [2, 5]] },
    { corners: [1, 4, 2, 5], label: 'Violeta·Ámbar / Verde·Turquesa', dots: [[1, 4], [2, 5]] },
  ],
  6: [
    { corners: [0, 1, 2, 3, 4, 5], label: 'Todas las esquinas activas', dots: [[0, 3], [1, 4], [2, 5]] },
  ],
};

const LINE_SECTION_TITLE: Record<SupportedPlayerCount, string> = {
  2: 'Línea de colores (1 activa)',
  3: 'Triángulo de colores (3 activas)',
  4: 'Líneas de colores (2 activas)',
  6: 'Líneas de colores (3 activas)',
};

const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Clásico',
  blitz: 'Relámpago',
  arcane: 'Arcano',
};

const CPU_DIFF_OPTIONS: Array<{ id: CpuDifficulty; label: string }> = [
  { id: 'easy', label: 'Fácil' },
  { id: 'medium', label: 'Normal' },
  { id: 'hard', label: 'Difícil' },
];

export const LobbyView: React.FC<LobbyViewProps> = ({
  profile,
  isFirebaseConfigured,
  isSignedIn,
  friendships,
  incomingInvites,
  onBack,
  onSignInRequest,
  onEnterRoom,
  onOpenSocial,
}) => {
  const [tab, setTab] = useState<LobbyTab>('public');
  const [publicRooms, setPublicRooms] = useState<OnlineRoom[]>([]);
  const [myRooms, setMyRooms] = useState<OnlineRoom[]>([]);
  const [loadingMyRooms, setLoadingMyRooms] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [maxPlayers, setMaxPlayers] = useState<SupportedPlayerCount>(2);
  const [turnTimer, setTurnTimer] = useState<0 | 60>(0);
  const [blitzSeconds, setBlitzSeconds] = useState<10 | 20 | 30>(20);
  const [cpuCount, setCpuCount] = useState<number>(0);
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>(profile.cpuDifficulty || 'medium');
  const [linePresetIdx, setLinePresetIdx] = useState<number>(0);
  const [hostCornerId, setHostCornerId] = useState<CornerId>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presets = LINE_PRESETS[maxPlayers];
  const activePreset = presets[linePresetIdx] ?? presets[0];
  const activeCorners = activePreset.corners;
  const effectiveHostCorner: CornerId = activeCorners.includes(hostCornerId)
    ? hostCornerId
    : activeCorners[0];
  const hostColorMeta = CORNER_COLORS[effectiveHostCorner];

  const loadMyRooms = useCallback(async () => {
    if (!isFirebaseConfigured || !isSignedIn || profile.uid === 'local') {
      setMyRooms([]);
      return;
    }
    setLoadingMyRooms(true);
    try {
      const rooms = await getMyOnlineRooms(profile.uid);
      setMyRooms(rooms);
    } finally {
      setLoadingMyRooms(false);
    }
  }, [isFirebaseConfigured, isSignedIn, profile.uid]);

  useEffect(() => {
    if (!isFirebaseConfigured || !isSignedIn) return;
    const unsub = subscribePublicRooms(setPublicRooms, (e) => setError(e.message));
    return () => unsub();
  }, [isFirebaseConfigured, isSignedIn]);

  useEffect(() => {
    if (tab === 'create') {
      void loadMyRooms();
    }
  }, [tab, loadMyRooms]);

  const handleSelectMaxPlayers = (nextMax: SupportedPlayerCount) => {
    setMaxPlayers(nextMax);
    setCpuCount((prev) => Math.min(prev, nextMax - 1));
    setLinePresetIdx(0);
    setHostCornerId(LINE_PRESETS[nextMax][0].corners[0]);
  };

  const handleSelectLinePreset = (idx: number) => {
    const nextPreset = presets[idx];
    if (!nextPreset) return;
    setLinePresetIdx(idx);
    if (!nextPreset.corners.includes(hostCornerId)) {
      setHostCornerId(nextPreset.corners[0]);
    }
  };

  const handleInvertHostCorner = () => {
    const currentIdx = activeCorners.indexOf(effectiveHostCorner);
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % activeCorners.length : 0;
    setHostCornerId(activeCorners[nextIdx]);
  };

  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const handleCreate = async (overridePublic?: boolean) => {
    if (!isSignedIn) {
      onSignInRequest();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const room = await createOnlineRoom({
        hostProfile: profile,
        isPublic: overridePublic !== undefined ? overridePublic : isPublic,
        gameMode,
        maxPlayers,
        turnTimer: gameMode === 'blitz' ? 0 : turnTimer,
        blitzSeconds,
        activeCorners,
        hostCornerId: effectiveHostCorner,
        cpuCount,
        cpuDifficulty,
      });
      onEnterRoom(room);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la sala.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (code: string) => {
    if (!isSignedIn) {
      onSignInRequest();
      return;
    }
    const clean = code.trim().toUpperCase();
    if (clean.length !== 6) {
      setError('Ingresa un código válido de 6 caracteres.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const room = await joinOnlineRoom(clean, profile);
      onEnterRoom(room);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se pudo entrar a la sala.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (invite: MatchInviteDoc) => {
    setBusy(true);
    setError(null);
    try {
      await respondMatchInvite(invite.id);
      const room = await joinOnlineRoom(invite.roomCode, profile);
      onEnterRoom(room);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'La sala ya no está disponible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 pb-28 pt-5 sm:pt-7">
      <header className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#342F4C] bg-[#161421] text-white hover:border-[#7C3AED] cursor-pointer"
            aria-label="Volver"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white truncate">
              Lobby Online
            </h1>
            <p className="text-xs text-[#9490A8] truncate">Salas en vivo compatibles con Android</p>
          </div>
        </div>
      </header>

      {!isFirebaseConfigured ? (
        <FirebaseSetupNotice />
      ) : !isSignedIn ? (
        <div className="rounded-2xl border border-[#342F4C] bg-[#161421] p-6 text-center">
          <h2 className="font-display text-xl font-bold text-white">Inicia sesión con Google</h2>
          <p className="mt-2 mx-auto max-w-md text-sm text-[#9490A8]">
            Las salas online utilizan Google Sign-In para proteger tu identidad, amigos y clasificación Elo entre Android y web.
          </p>
          <button
            type="button"
            onClick={onSignInRequest}
            className="mt-5 rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] px-6 py-3 text-sm font-semibold text-white cursor-pointer"
          >
            Iniciar sesión con Google
          </button>
        </div>
      ) : (
        <>
          {/* Segmented Tabs: Públicas / Crear / Código / Amigos */}
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#262238] bg-[#161421] p-1">
            {(
              [
                { id: 'public', label: 'Públicas' },
                { id: 'create', label: 'Crear' },
                { id: 'code', label: 'Código' },
                { id: 'friends', label: 'Amigos' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#9490A8] hover:text-white'
                }`}
              >
                <span>{t.label}</span>
                {t.id === 'friends' && incomingInvites.length > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#10B981] px-1 text-[10px] font-bold text-[#052E16]">
                    {incomingInvites.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-[#EF4444]/40 bg-[#331822] px-4 py-3 text-xs text-white">
              {error}
            </div>
          )}

          {/* Tab: Públicas */}
          {tab === 'public' && (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#9490A8]">
                  <span className="font-mono-num text-white font-semibold">{publicRooms.length}</span>{' '}
                  salas esperando jugadores
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCreate(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Crear sala pública</span>
                </button>
              </div>

              {publicRooms.length === 0 ? (
                <div className="rounded-2xl border border-[#342F4C] bg-[#161421] p-8 text-center">
                  <Globe size={28} className="mx-auto text-[#9490A8]" />
                  <p className="mt-3 text-sm font-medium text-white">No hay salas públicas abiertas ahora</p>
                  <p className="mt-1 text-xs text-[#9490A8]">
                    Crea una nueva sala pública para jugar por Elo contra jugadores de Android o web.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {publicRooms.map((room) => (
                    <div
                      key={room.roomCode}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-[#342F4C] bg-[#161421] p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-sm font-bold text-white">{room.roomCode}</span>
                          <span className="text-xs text-[#9490A8]">·</span>
                          <span className="text-xs font-medium text-[#9D6BFF]">{MODE_LABELS[room.gameMode]}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#9490A8] truncate">
                          {room.players[0]?.name ?? 'Anfitrión'}
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono-num">
                            {room.players.length}/{room.maxPlayers}
                          </span>
                          {room.gameMode === 'blitz' && room.blitzSeconds
                            ? ` · ${room.blitzSeconds}s`
                            : room.turnTimer > 0
                              ? ` · ${room.turnTimer}s`
                              : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleJoin(room.roomCode)}
                        className="rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] px-4 py-2 text-xs font-bold text-[#0B0A10] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Entrar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab: Crear (Adaptativo Escritorio / Móvil, fiel a la app de Android) */}
          {tab === 'create' && (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
                {/* Columna izquierda: Configuración de partida */}
                <div className="lg:col-span-7 space-y-4">
                  {/* 1. Modo de juego */}
                  <section>
                    <h2 className="text-sm font-semibold text-white mb-2.5">Modo de juego</h2>
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {(
                        [
                          {
                            id: 'classic',
                            label: 'Clásico',
                            subtitle: 'Tradicional',
                            icon: LayoutGrid,
                            iconColor: 'text-white',
                            idleIconColor: 'text-[#CBD5E1]',
                          },
                          {
                            id: 'arcane',
                            label: 'Batalla Arcano',
                            subtitle: 'Poderes',
                            icon: Sparkles,
                            iconColor: 'text-white',
                            idleIconColor: 'text-[#38BDF8]',
                          },
                          {
                            id: 'blitz',
                            label: 'Relámpago',
                            subtitle: '10·20·30s · +5s',
                            icon: Zap,
                            iconColor: 'text-white',
                            idleIconColor: 'text-[#2DD4BF]',
                          },
                        ] as const
                      ).map(({ id, label, subtitle, icon: Icon, iconColor, idleIconColor }) => {
                        const active = gameMode === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setGameMode(id)}
                            className={`flex flex-col items-center justify-center rounded-2xl border px-2 py-4 sm:py-5 text-center transition-all cursor-pointer ${
                              active
                                ? 'border-[#60A5FA] bg-[#3B82F6] text-white shadow-[0_8px_24px_rgba(59,130,246,0.28)]'
                                : 'border-[#252B3F] bg-[#121622] text-[#E2E8F0] hover:border-[#3B82F6]/60'
                            }`}
                          >
                            <span
                              className={`flex h-10 w-10 items-center justify-center rounded-xl mb-2.5 ${
                                active ? 'bg-white/20' : 'bg-[#1A2235]'
                              }`}
                            >
                              <Icon size={20} className={active ? iconColor : idleIconColor} />
                            </span>
                            <span className="text-xs sm:text-sm font-bold leading-tight">
                              {label}
                            </span>
                            <span
                              className={`mt-1 text-[10px] sm:text-[11px] leading-tight ${
                                active ? 'text-white/85' : 'text-[#8B95B0]'
                              }`}
                            >
                              {subtitle}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 2. Límite de tiempo por turno / Reloj personal */}
                  <section className="rounded-2xl border border-[#252B3F] bg-[#121622] p-4 sm:p-5">
                    <h3 className="text-sm font-semibold text-white mb-3">
                      {gameMode === 'blitz'
                        ? 'Reloj personal (Relámpago)'
                        : 'Límite de tiempo por turno'}
                    </h3>
                    {gameMode === 'blitz' ? (
                      <>
                        <div className="grid grid-cols-3 gap-2.5">
                          {([10, 20, 30] as const).map((sec) => {
                            const active = blitzSeconds === sec;
                            return (
                              <button
                                key={sec}
                                type="button"
                                onClick={() => setBlitzSeconds(sec)}
                                className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 font-mono-num text-sm font-semibold transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                                    : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                                }`}
                              >
                                <Zap size={14} />
                                <span>{sec}s</span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-2.5 text-[11px] text-[#8B95B0]">
                          Cada movimiento válido suma +5s a tu reloj personal.
                        </p>
                      </>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setTurnTimer(0)}
                          className={`flex items-center justify-center gap-2 rounded-xl border py-3 px-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                            turnTimer === 0
                              ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                              : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                          }`}
                        >
                          <InfinityIcon size={16} />
                          <span>Sin límite</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTurnTimer(60)}
                          className={`flex items-center justify-center gap-2 rounded-xl border py-3 px-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                            turnTimer === 60
                              ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                              : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                          }`}
                        >
                          <Timer size={16} />
                          <span>1 Minuto (60s)</span>
                        </button>
                      </div>
                    )}
                  </section>

                  {/* 3. Visibilidad: Sala Privada / Pública */}
                  <section className="rounded-2xl border border-[#252B3F] bg-[#121622] p-4 sm:p-5">
                    <div className="flex items-start gap-3 mb-3.5">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          isPublic
                            ? 'bg-[#10B981]/15 text-[#10B981]'
                            : 'bg-[#3B82F6]/15 text-[#60A5FA]'
                        }`}
                      >
                        {isPublic ? <Globe size={19} /> : <Lock size={19} />}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white">
                          {isPublic ? 'Sala Pública' : 'Sala Privada'}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#8B95B0] leading-snug">
                          {isPublic
                            ? 'Aparece en el lobby y cuenta para tu clasificación Elo.'
                            : 'Solo pueden entrar amigos que tengan el código de 6 letras.'}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIsPublic(false)}
                        className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          !isPublic
                            ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                            : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                        }`}
                      >
                        <Lock size={15} />
                        <span>Privada</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPublic(true)}
                        className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          isPublic
                            ? 'border-[#10B981] bg-[#10B981] text-[#052E16]'
                            : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#10B981]/50'
                        }`}
                      >
                        <Globe size={15} className={isPublic ? '' : 'text-[#10B981]'} />
                        <span>Pública</span>
                      </button>
                    </div>
                  </section>

                  {/* 4. Cupo de la sala */}
                  <section className="rounded-2xl border border-[#252B3F] bg-[#121622] p-4 sm:p-5">
                    <h3 className="text-sm font-semibold text-white">Cupo de la sala</h3>
                    <p className="mt-0.5 text-xs text-[#8B95B0] mb-3.5">
                      Jugarás como &ldquo;{profile.displayName}&rdquo;
                    </p>
                    <div className="grid grid-cols-4 gap-2.5">
                      {([2, 3, 4, 6] as const).map((n) => {
                        const active = maxPlayers === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleSelectMaxPlayers(n)}
                            className={`rounded-xl border py-3 font-mono-num text-sm sm:text-base font-bold transition-colors cursor-pointer ${
                              active
                                ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                                : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                            }`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 5. Agregar CPU (opcional) */}
                  <section className="rounded-2xl border border-[#252B3F] bg-[#121622] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Bot size={17} className="text-[#CBD5E1]" />
                        <span>Agregar CPU (opcional)</span>
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          cpuCount > 0
                            ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                            : 'bg-[#1E2538] text-[#8B95B0]'
                        }`}
                      >
                        {cpuCount === 0 ? 'Sin CPU' : `${cpuCount} CPU`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#8B95B0] mb-3.5">
                      Puedes agregar de 0 a {maxPlayers - 1} CPU para esta sala de {maxPlayers}{' '}
                      jugadores.
                    </p>
                    <div
                      className={`grid gap-2 ${
                        maxPlayers === 2
                          ? 'grid-cols-2'
                          : maxPlayers === 3
                            ? 'grid-cols-3'
                            : maxPlayers === 4
                              ? 'grid-cols-4'
                              : 'grid-cols-3 sm:grid-cols-6'
                      }`}
                    >
                      {Array.from({ length: maxPlayers }, (_, count) => {
                        const active = cpuCount === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setCpuCount(count)}
                            className={`rounded-xl border py-3 font-mono-num text-sm font-bold transition-colors cursor-pointer ${
                              active
                                ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                                : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                            }`}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                    {cpuCount > 0 && (
                      <div className="mt-3.5 pt-3 border-t border-[#20273B] flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#8B95B0]">Dificultad de la CPU</span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {CPU_DIFF_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setCpuDifficulty(opt.id)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                cpuDifficulty === opt.id
                                  ? 'border-[#60A5FA] bg-[#3B82F6]/25 text-[#93C5FD]'
                                  : 'border-[#252B3F] bg-[#171D2D] text-[#94A3B8] hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </div>

                {/* Columna derecha: Líneas y tu color + botón principal (sticky en escritorio) */}
                <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-6">
                  <section className="rounded-2xl border border-[#252B3F] bg-[#121622] p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white">Líneas y tu color</h3>
                        <p className="mt-0.5 text-xs text-[#8B95B0] leading-snug">
                          Elige una línea de colores y qué extremo serás
                        </p>
                      </div>
                      <span
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold text-white"
                        style={{
                          borderColor: `${hostColorMeta.primary}80`,
                          backgroundColor: `${hostColorMeta.primary}22`,
                        }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: hostColorMeta.primary }}
                        />
                        <span>{hostColorMeta.name}</span>
                      </span>
                    </div>

                    {/* Vista previa interactiva del tablero */}
                    <div className="py-1">
                      <RoomLinesPreview
                        boardTheme={profile.boardTheme}
                        activeCorners={activeCorners}
                        hostCornerId={effectiveHostCorner}
                        onSelectCorner={setHostCornerId}
                      />
                    </div>

                    {/* Línea de colores */}
                    <div>
                      <p className="text-xs text-[#8B95B0] mb-2">
                        {LINE_SECTION_TITLE[maxPlayers]}
                      </p>
                      <div
                        className={`grid gap-2 ${
                          maxPlayers === 2
                            ? 'grid-cols-3'
                            : maxPlayers === 3
                              ? 'grid-cols-2'
                              : 'grid-cols-1'
                        }`}
                      >
                        {presets.map((preset, idx) => {
                          const active = idx === linePresetIdx;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => handleSelectLinePreset(idx)}
                              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                                  : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                              }`}
                            >
                              <span className="inline-flex flex-wrap items-center justify-center gap-1">
                                {preset.dots.map((group, gIdx) => (
                                  <span
                                    key={gIdx}
                                    className="inline-flex items-center gap-0.5"
                                  >
                                    {group.map((cId, cIdx) => (
                                      <React.Fragment key={cId}>
                                        <span
                                          className="h-2.5 w-2.5 rounded-full ring-1 ring-white/25"
                                          style={{ backgroundColor: CORNER_COLORS[cId].primary }}
                                        />
                                        {cIdx < group.length - 1 && (
                                          <span className="text-[10px] opacity-60">–</span>
                                        )}
                                      </React.Fragment>
                                    ))}
                                    {gIdx < preset.dots.length - 1 && (
                                      <span className="mx-0.5 text-[10px] opacity-50">/</span>
                                    )}
                                  </span>
                                ))}
                                {active && <Check size={12} className="ml-0.5 shrink-0" />}
                              </span>
                              <span className="text-[10px] sm:text-[11px] font-medium leading-tight">
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selector de color del anfitrión + Invertir */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-xs text-[#8B95B0]">¿Qué color quieres ser?</span>
                        <button
                          type="button"
                          onClick={handleInvertHostCorner}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3650] bg-[#1A2235] hover:border-[#60A5FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition-colors cursor-pointer"
                        >
                          <ArrowLeftRight size={12} />
                          <span>Invertir</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeCorners.map((cId) => {
                          const cMeta = CORNER_COLORS[cId];
                          const isHost = cId === effectiveHostCorner;
                          return (
                            <button
                              key={cId}
                              type="button"
                              onClick={() => setHostCornerId(cId)}
                              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                                isHost
                                  ? 'border-[#60A5FA] bg-[#3B82F6] text-white'
                                  : 'border-[#252B3F] bg-[#171D2D] text-[#CBD5E1] hover:border-[#3B82F6]/50'
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/25"
                                style={{ backgroundColor: cMeta.primary }}
                              />
                              <span className="leading-tight">
                                <span className="block text-xs font-semibold">{cMeta.name}</span>
                                {isHost && (
                                  <span className="block text-[10px] text-white/85">Tú</span>
                                )}
                              </span>
                              {isHost && <Check size={14} className="ml-0.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Botón principal de creación */}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreate(isPublic)}
                    className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 px-4 text-sm font-bold transition-all disabled:opacity-50 cursor-pointer ${
                      isPublic
                        ? 'bg-[#10B981] hover:bg-[#34D399] text-[#052E16] shadow-[0_8px_24px_rgba(16,185,129,0.25)]'
                        : 'bg-[#3B82F6] hover:bg-[#60A5FA] text-white shadow-[0_8px_24px_rgba(59,130,246,0.3)]'
                    }`}
                  >
                    {isPublic ? <Globe size={17} /> : <Lock size={17} />}
                    <span>
                      {busy
                        ? 'Creando sala...'
                        : `${isPublic ? 'Crear sala pública' : 'Crear sala privada'} · ${hostColorMeta.name}`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Tus partidas online (ancho completo abajo) */}
              <section className="rounded-2xl border border-[#252B3F] bg-[#121622] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2.5 text-sm font-semibold text-white">
                    <CircleUser size={18} className="text-[#60A5FA]" />
                    <span>Tus partidas online</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => void loadMyRooms()}
                    disabled={loadingMyRooms}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2C3650] bg-[#171D2D] text-[#CBD5E1] hover:border-[#60A5FA] hover:text-white disabled:opacity-50 cursor-pointer"
                    aria-label="Actualizar tus partidas online"
                  >
                    <RefreshCw size={14} className={loadingMyRooms ? 'animate-spin' : ''} />
                  </button>
                </div>

                {myRooms.length === 0 ? (
                  <p className="mt-2.5 text-xs text-[#8B95B0]">
                    Sin partidas activas. Crea una sala o entra con un código.
                  </p>
                ) : (
                  <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {myRooms.map((room) => {
                      const isPlaying = room.status === 'playing';
                      return (
                        <div
                          key={room.roomCode}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#252B3F] bg-[#171D2D] p-3.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-sm font-bold text-white">
                                {room.roomCode}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  isPlaying
                                    ? 'bg-[#10B981]/15 text-[#34D399]'
                                    : 'bg-[#3B82F6]/15 text-[#93C5FD]'
                                }`}
                              >
                                {isPlaying ? 'En curso' : 'Esperando'}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#8B95B0] truncate">
                              {MODE_LABELS[room.gameMode]} ·{' '}
                              <span className="font-mono-num">
                                {room.players.length}/{room.maxPlayers}
                              </span>{' '}
                              · {room.isPublic ? 'Pública' : 'Privada'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onEnterRoom(room)}
                            className="shrink-0 rounded-xl bg-[#3B82F6] hover:bg-[#60A5FA] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                          >
                            Entrar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Tab: Código */}
          {tab === 'code' && (
            <div className="mt-5 rounded-2xl border border-[#342F4C] bg-[#161421] p-6 max-w-md mx-auto">
              <div className="flex items-center gap-3">
                <KeyRound size={20} className="text-[#06B6D4]" />
                <h2 className="font-display text-lg font-bold text-white">Unirse con código</h2>
              </div>
              <p className="mt-1.5 text-xs text-[#9490A8]">
                Escribe el código de 6 caracteres compartido desde Android o navegador.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleJoin(joinCode);
                }}
                className="mt-4 space-y-3"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="ABC234"
                  className="w-full rounded-xl border border-[#342F4C] bg-[#0B0A10] px-4 py-3.5 text-center font-mono-num text-xl font-bold tracking-[0.25em] text-white placeholder-[#9490A8]/50 focus:border-[#06B6D4] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || joinCode.length !== 6}
                  className="w-full rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] disabled:opacity-45 py-3 text-sm font-bold text-[#0B0A10] cursor-pointer"
                >
                  {busy ? 'Entrando...' : 'Entrar'}
                </button>
              </form>
            </div>
          )}

          {/* Tab: Amigos */}
          {tab === 'friends' && (
            <div className="mt-5 space-y-4">
              {incomingInvites.length > 0 && (
                <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-4 space-y-2.5">
                  <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                    <Mail size={15} className="text-[#06B6D4]" />
                    <span>Invitaciones pendientes</span>
                  </h3>
                  {incomingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#262238] bg-[#1D1A2B] p-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarIcon avatarId={inv.fromAvatarId} size={18} className="text-[#9D6BFF]" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{inv.fromName}</div>
                          <div className="text-xs text-[#9490A8]">
                            {MODE_LABELS[inv.gameMode]} · <span className="font-mono-num">{inv.roomCode}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAcceptInvite(inv)}
                        className="rounded-lg bg-[#7C3AED] hover:bg-[#9D6BFF] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                      >
                        Entrar
                      </button>
                    </div>
                  ))}
                </section>
              )}

              <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Users size={17} className="text-[#9D6BFF]" />
                    <span>Tus amigos</span>
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenSocial}
                    className="rounded-lg border border-[#342F4C] bg-[#1D1A2B] hover:border-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Abrir
                  </button>
                </div>

                {acceptedFriends.length === 0 ? (
                  <p className="text-xs text-[#9490A8]">
                    Aún no tienes amigos agregados. Abre la sección Social para buscar por código de 8 caracteres.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {acceptedFriends.map((f) => {
                      const peerUid = f.memberUids.find((u) => u !== profile.uid) ?? f.memberUids[0];
                      const peer = f.profiles[peerUid];
                      return (
                        <div
                          key={f.id}
                          className="flex items-center justify-between rounded-xl border border-[#262238] bg-[#1D1A2B] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarIcon avatarId={peer?.avatarId ?? 'moon'} size={18} className="text-[#9D6BFF]" />
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-white truncate">
                                {peer?.name ?? 'Jugador'}
                              </div>
                              <div className="font-mono-num text-[11px] text-[#9490A8]">
                                {peer?.friendCode}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={onOpenSocial}
                            className="rounded-lg border border-[#342F4C] bg-[#161421] hover:border-[#06B6D4] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Abrir
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};
