import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bot, Check, Copy, Play, Send, Trash2, UserPlus } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { CORNER_COLORS, PRESENCE_GRACE_MS } from '../game/constants';
import {
  addBotToRoom,
  removeBotFromRoom,
  sendMatchInvite,
  sendRoomMessage,
  startOnlineRoom,
  subscribeRoomMessages,
} from '../services/firebaseService';
import type { ChatMessage, FriendshipDoc, OnlineRoom, UserProfile } from '../types/game';

interface WaitingRoomViewProps {
  room: OnlineRoom;
  profile: UserProfile;
  friendships: FriendshipDoc[];
  onLeave: () => void;
}

function presenceIsActive(entry: { active: boolean; seenAt: number | { toMillis?: () => number } } | undefined): boolean {
  if (!entry || !entry.active) return false;
  const ms =
    typeof entry.seenAt === 'number'
      ? entry.seenAt
      : entry.seenAt?.toMillis?.() ?? 0;
  return Date.now() - ms <= PRESENCE_GRACE_MS;
}

export const WaitingRoomView: React.FC<WaitingRoomViewProps> = ({
  room,
  profile,
  friendships,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invitedUids, setInvitedUids] = useState<Set<string>>(new Set());

  const isHost = room.hostUid === profile.uid;
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');
  const isMember = room.memberUids.includes(profile.uid);

  useEffect(() => {
    if (!isMember) return;
    const unsub = subscribeRoomMessages(room.roomCode, setMessages, (err) => {
      if (err.code === 'permission-denied') {
        setMessages([]);
      }
    });
    return () => unsub();
  }, [room.roomCode, isMember]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleStart = async () => {
    setBusy(true);
    setError(null);
    try {
      await startOnlineRoom(room.roomCode);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar la partida.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = () => {
    onLeave();
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    const myPlayer = room.players.find((p) => p.uid === profile.uid);
    const txt = chatText;
    setChatText('');
    await sendRoomMessage({
      roomCode: room.roomCode,
      senderUid: profile.uid,
      senderName: profile.displayName,
      senderCornerId: myPlayer?.cornerId ?? 0,
      senderAvatarId: profile.avatarId,
      text: txt,
    });
  };

  const handleInviteFriend = async (toUid: string) => {
    await sendMatchInvite({
      roomCode: room.roomCode,
      gameMode: room.gameMode,
      maxPlayers: room.maxPlayers,
      from: profile,
      toUid,
    });
    setInvitedUids((prev) => new Set(prev).add(toUid));
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pb-16 pt-5 sm:pt-7 lg:pt-8">
      <header className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleLeave}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink hover:border-danger hover:text-danger cursor-pointer"
            aria-label="Salir de la sala"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-ink truncate">
              Sala en espera
            </h1>
            <p className="text-xs text-muted truncate">
              {room.isPublic ? 'Pública (Elo)' : 'Privada'}
              <span aria-hidden="true"> · </span>
              {room.gameMode === 'classic'
                ? 'Clásico'
                : room.gameMode === 'blitz'
                  ? `Relámpago ${room.blitzSeconds ?? 20}s`
                  : 'Arcano'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface hover:border-secondary px-3.5 py-2 cursor-pointer theme-shadow"
        >
          <span className="font-mono-num text-base font-bold tracking-widest text-ink">
            {room.roomCode}
          </span>
          {copied ? <Check size={15} className="text-success" /> : <Copy size={15} className="text-muted" />}
        </button>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-danger/40 bg-danger-bg px-4 py-3 text-xs text-danger-ink">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Players list */}
        <section className="lg:col-span-7 rounded-2xl border border-line bg-surface p-5 flex flex-col theme-shadow">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-ink">
              Jugadores <span className="font-mono-num text-muted">{room.players.length}/{room.maxPlayers}</span>
            </h2>
            {isHost && room.players.length < room.maxPlayers && (
              <button
                type="button"
                onClick={() => addBotToRoom(room.roomCode)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated hover:border-secondary px-3 py-1.5 text-xs font-semibold text-ink cursor-pointer"
              >
                <Bot size={14} className="text-secondary" />
                <span>Añadir CPU</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5 flex-1">
            {room.players.map((p) => {
              const col = CORNER_COLORS[p.cornerId];
              const isBot = Boolean(p.isBot || p.uid.startsWith('cpu_'));
              const active = isBot || presenceIsActive(room.presence?.[p.uid]);
              return (
                <div
                  key={p.uid}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-elevated px-3.5 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 bg-surface"
                      style={{ borderColor: col.primary }}
                    >
                      {isBot ? (
                        <Bot size={17} style={{ color: col.primary }} />
                      ) : (
                        <AvatarIcon avatarId={p.avatarId ?? 'moon'} size={17} className="text-ink" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink truncate">{p.name}</span>
                        {p.uid === room.hostUid && (
                          <span className="text-[11px] font-semibold text-accent-bright">Anfitrión</span>
                        )}
                      </div>
                      <div className="text-xs text-muted">
                        <span style={{ color: col.primary }} className="font-semibold">{col.name}</span>
                        {!isBot && typeof p.elo === 'number' && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono-num">Elo {p.elo}</span>
                          </>
                        )}
                        <span aria-hidden="true"> · </span>
                        <span className={active ? 'text-success font-medium' : 'text-muted'}>
                          {active ? 'Conectado' : 'Ausente'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isHost && isBot && (
                    <button
                      type="button"
                      onClick={() => removeBotFromRoom(room.roomCode, p.uid)}
                      className="rounded-lg p-2 text-muted hover:bg-danger-bg hover:text-danger cursor-pointer"
                      aria-label="Quitar CPU"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {acceptedFriends.length > 0 && room.players.length < room.maxPlayers && (
            <div className="mt-5 border-t border-line-subtle pt-4">
              <p className="text-xs font-medium text-muted mb-2">Invitar amigos</p>
              <div className="flex flex-wrap gap-2">
                {acceptedFriends.map((f) => {
                  const peerUid = f.memberUids.find((u) => u !== profile.uid) ?? '';
                  if (room.memberUids.includes(peerUid)) return null;
                  const peer = f.profiles[peerUid];
                  const sent = invitedUids.has(peerUid);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      disabled={sent}
                      onClick={() => handleInviteFriend(peerUid)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated hover:border-accent disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-ink cursor-pointer"
                    >
                      <UserPlus size={13} className="text-secondary" />
                      <span>{sent ? `Invitado (${peer?.name})` : peer?.name ?? 'Amigo'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-line-subtle">
            {isHost ? (
              <button
                type="button"
                disabled={busy || room.players.length < 2}
                onClick={handleStart}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-bright disabled:opacity-45 py-3 text-sm font-semibold text-accent-fg accent-shadow cursor-pointer"
              >
                <Play size={16} />
                <span>{room.players.length < 2 ? 'Esperando al menos 2 jugadores' : 'Iniciar partida'}</span>
              </button>
            ) : (
              <p className="text-center text-xs text-muted">
                Esperando a que el anfitrión inicie la partida...
              </p>
            )}
          </div>
        </section>

        {/* Room chat */}
        <section className="lg:col-span-5 rounded-2xl border border-line bg-surface p-5 flex flex-col min-h-[340px] lg:min-h-[420px] theme-shadow">
          <h2 className="font-display text-base font-bold text-ink mb-3">Chat de sala</h2>
          <div className="flex-1 overflow-y-auto space-y-2 max-h-[320px] pr-1">
            {messages.length === 0 ? (
              <p className="text-xs text-muted py-8 text-center">Saluda a tus rivales.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    m.senderUid === profile.uid
                      ? 'border-accent/40 bg-deep ml-6'
                      : 'border-line-subtle bg-elevated mr-6'
                  }`}
                >
                  <div className="font-semibold text-ink">{m.senderName}</div>
                  <div className="mt-0.5 text-muted break-words">{m.text}</div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
            <input
              type="text"
              maxLength={240}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Escribe un mensaje..."
              className="flex-1 rounded-xl border border-line bg-elevated px-3.5 py-2 text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent hover:bg-accent-bright text-accent-fg cursor-pointer"
              aria-label="Enviar"
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
