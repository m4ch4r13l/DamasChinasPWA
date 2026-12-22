import React, { useEffect, useState } from 'react';
import { ArrowLeft, Globe, Lock, Plus, Users, KeyRound, Mail, Sparkles, Timer, CircleDot } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { FirebaseSetupNotice } from '../components/FirebaseSetupNotice';
import {
  createOnlineRoom,
  joinOnlineRoom,
  respondMatchInvite,
  subscribePublicRooms,
} from '../services/firebaseService';
import type {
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

const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Clásico',
  blitz: 'Blitz',
  arcane: 'Arcano',
};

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
  const [joinCode, setJoinCode] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [gameMode, setGameMode] = useState<GameMode>('classic');
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4 | 5 | 6>(2);
  const [turnTimer, setTurnTimer] = useState<0 | 60>(0);
  const [blitzSeconds, setBlitzSeconds] = useState<10 | 20 | 30>(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !isSignedIn) return;
    const unsub = subscribePublicRooms(setPublicRooms, (e) => setError(e.message));
    return () => unsub();
  }, [isFirebaseConfigured, isSignedIn]);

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
      await respondMatchInvite(invite.id, 'accepted');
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
                className={`rounded-lg py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#9490A8] hover:text-white'
                }`}
              >
                {t.label}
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

          {/* Tab: Crear */}
          {tab === 'create' && (
            <div className="mt-5 rounded-2xl border border-[#342F4C] bg-[#161421] p-5 sm:p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-[#9490A8] mb-2">Visibilidad</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold cursor-pointer ${
                      isPublic
                        ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                        : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                    }`}
                  >
                    <Globe size={16} className={isPublic ? 'text-[#9D6BFF]' : ''} />
                    <span>Pública (Elo)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold cursor-pointer ${
                      !isPublic
                        ? 'border-[#06B6D4] bg-[#1F1C2E] text-white'
                        : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                    }`}
                  >
                    <Lock size={16} className={!isPublic ? 'text-[#06B6D4]' : ''} />
                    <span>Privada (código)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-medium text-[#9490A8] mb-2">Modo</label>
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
                        className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold cursor-pointer ${
                          gameMode === id
                            ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                            : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                        }`}
                      >
                        <Icon size={15} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9490A8] mb-2">Máx. jugadores</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {([2, 3, 4, 5, 6] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMaxPlayers(n)}
                        className={`rounded-xl border py-2.5 font-mono-num text-sm font-bold cursor-pointer ${
                          maxPlayers === n
                            ? 'border-[#06B6D4] bg-[#1F1C2E] text-white'
                            : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                {gameMode === 'blitz' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#9490A8] mb-2">Reloj personal</label>
                    <div className="grid grid-cols-3 gap-2">
                      {([10, 20, 30] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setBlitzSeconds(s)}
                          className={`rounded-xl border py-2.5 font-mono-num text-xs font-semibold cursor-pointer ${
                            blitzSeconds === s
                              ? 'border-[#06B6D4] bg-[#1F1C2E] text-white'
                              : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                          }`}
                        >
                          {s}s
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#9490A8] mb-2">Temporizador de turno</label>
                    <div className="grid grid-cols-2 gap-2">
                      {([0, 60] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTurnTimer(t)}
                          className={`rounded-xl border py-2.5 text-xs font-semibold cursor-pointer ${
                            turnTimer === t
                              ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                              : 'border-[#262238] bg-[#0B0A10] text-[#9490A8]'
                          }`}
                        >
                          {t === 0 ? 'Sin límite' : '60 seg'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleCreate(isPublic)}
                className="w-full rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] disabled:opacity-50 py-3 text-sm font-semibold text-white cursor-pointer"
              >
                {busy ? 'Creando sala...' : isPublic ? 'Crear sala pública' : 'Crear sala privada'}
              </button>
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
                      const peerUid = f.uids.find((u) => u !== profile.uid) ?? f.uids[0];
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
                                {peer?.displayName ?? 'Jugador'}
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
