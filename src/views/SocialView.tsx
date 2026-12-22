import React, { useEffect, useState } from 'react';
import { Check, MessageSquare, Search, Send, Trash2, UserPlus, X } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { FirebaseSetupNotice } from '../components/FirebaseSetupNotice';
import {
  acceptFriendRequest,
  findPlayerByFriendCode,
  removeFriendship,
  sendDirectMessage,
  sendFriendRequest,
  subscribeDirectMessages,
} from '../services/firebaseService';
import type {
  ChatMessage,
  FriendshipDoc,
  PlayerDirectoryEntry,
  UserProfile,
} from '../types/game';

interface SocialViewProps {
  profile: UserProfile;
  isFirebaseConfigured: boolean;
  isSignedIn: boolean;
  friendships: FriendshipDoc[];
  onSignInRequest: () => void;
}

export const SocialView: React.FC<SocialViewProps> = ({
  profile,
  isFirebaseConfigured,
  isSignedIn,
  friendships,
  onSignInRequest,
}) => {
  const [searchCode, setSearchCode] = useState('');
  const [searchResult, setSearchResult] = useState<PlayerDirectoryEntry | null>(null);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const [activePeerUid, setActivePeerUid] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<ChatMessage[]>([]);
  const [msgText, setMsgText] = useState('');

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const incoming = friendships.filter(
    (f) => f.status === 'pending' && f.requesterUid !== profile.uid,
  );
  const outgoing = friendships.filter(
    (f) => f.status === 'pending' && f.requesterUid === profile.uid,
  );

  useEffect(() => {
    if (!activePeerUid || !isSignedIn) {
      setDirectMessages([]);
      return;
    }
    const unsub = subscribeDirectMessages(profile.uid, activePeerUid, setDirectMessages);
    return () => unsub();
  }, [activePeerUid, profile.uid, isSignedIn]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setSearchMsg(null);
    setSearchResult(null);
    try {
      const found = await findPlayerByFriendCode(searchCode);
      if (!found) {
        setSearchMsg('No se encontró ningún jugador con ese código.');
      } else {
        setSearchResult(found);
      }
    } catch (err: unknown) {
      setSearchMsg(err instanceof Error ? err.message : 'Error al buscar.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (target: PlayerDirectoryEntry) => {
    try {
      await sendFriendRequest(profile, target);
      setSearchMsg('Solicitud enviada.');
      setSearchResult(null);
      setSearchCode('');
    } catch (err: unknown) {
      setSearchMsg(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    }
  };

  const handleSendDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeerUid || !msgText.trim()) return;
    const text = msgText;
    setMsgText('');
    await sendDirectMessage({
      sender: profile,
      peerUid: activePeerUid,
      peerName: activePeerProfile?.name,
      peerAvatarId: activePeerProfile?.avatarId,
      text,
    });
  };

  const activePeerProfile = (() => {
    if (!activePeerUid) return null;
    const f = accepted.find((item) => item.memberUids.includes(activePeerUid));
    return f?.profiles[activePeerUid] ?? null;
  })();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pb-28 lg:pb-10 pt-5 sm:pt-7 lg:pt-8 space-y-5">
      <header>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink">Social</h1>
        <p className="mt-1 text-sm text-muted">
          Agrega amigos con su código de 8 caracteres y chatea en vivo.
        </p>
      </header>

      {!isFirebaseConfigured ? (
        <FirebaseSetupNotice />
      ) : !isSignedIn ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center theme-shadow">
          <p className="text-sm text-muted">Inicia sesión con Google para ver tus amigos y mensajes directos.</p>
          <button
            type="button"
            onClick={onSignInRequest}
            className="mt-4 rounded-xl bg-accent hover:bg-accent-bright px-5 py-2.5 text-sm font-semibold text-accent-fg accent-shadow cursor-pointer"
          >
            Iniciar sesión con Google
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 space-y-4">
            {/* Search by friendCode */}
            <section className="rounded-2xl border border-line bg-surface p-5 theme-shadow">
              <h2 className="font-display text-base font-bold text-ink">Buscar jugador</h2>
              <form onSubmit={handleSearch} className="mt-3 flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="Código de 8 caracteres"
                  className="flex-1 rounded-xl border border-line bg-elevated px-3.5 py-2.5 font-mono-num text-sm tracking-wider text-ink placeholder-muted focus:border-secondary focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching || searchCode.length < 4}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-secondary hover:opacity-90 disabled:opacity-45 px-4 py-2.5 text-xs font-bold text-secondary-fg cursor-pointer"
                >
                  <Search size={15} />
                  <span>Buscar</span>
                </button>
              </form>

              {searchMsg && <p className="mt-3 text-xs text-muted">{searchMsg}</p>}

              {searchResult && (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-elevated p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarIcon avatarId={searchResult.avatarId} size={20} className="text-accent-bright" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-ink truncate">{searchResult.displayName}</div>
                      <div className="font-mono-num text-xs text-muted">
                        {searchResult.friendCode} · {searchResult.trophiesCount} trofeos
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddFriend(searchResult)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent hover:bg-accent-bright px-3 py-1.5 text-xs font-semibold text-accent-fg cursor-pointer"
                  >
                    <UserPlus size={14} />
                    <span>Agregar</span>
                  </button>
                </div>
              )}
            </section>

            {/* Incoming requests */}
            {incoming.length > 0 && (
              <section className="rounded-2xl border border-line bg-surface p-5 space-y-2.5 theme-shadow">
                <h2 className="font-display text-sm font-bold text-ink">Solicitudes recibidas</h2>
                {incoming.map((f) => {
                  const peerUid = f.memberUids.find((u) => u !== profile.uid) ?? '';
                  const peer = f.profiles[peerUid];
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-xl border border-line-subtle bg-elevated px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarIcon avatarId={peer?.avatarId ?? 'moon'} size={18} className="text-secondary" />
                        <span className="text-sm text-ink truncate">{peer?.name ?? 'Jugador'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => acceptFriendRequest(f.id)}
                          className="rounded-lg bg-success p-1.5 text-success-fg cursor-pointer"
                          aria-label="Aceptar"
                        >
                          <Check size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFriendship(f.id)}
                          className="rounded-lg bg-danger-bg p-1.5 text-danger cursor-pointer"
                          aria-label="Rechazar"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Accepted friends */}
            <section className="rounded-2xl border border-line bg-surface p-5 theme-shadow">
              <h2 className="font-display text-base font-bold text-ink mb-3">
                Amigos <span className="font-mono-num text-muted">{accepted.length}</span>
              </h2>
              {accepted.length === 0 ? (
                <p className="text-xs text-muted">
                  Tu lista de amigos está vacía. Comparte tu código{' '}
                  <span className="font-mono-num font-semibold text-ink">{profile.friendCode ?? ''}</span>.
                </p>
              ) : (
                <div className="space-y-2">
                  {accepted.map((f) => {
                    const peerUid = f.memberUids.find((u) => u !== profile.uid) ?? '';
                    const peer = f.profiles[peerUid];
                    const selected = activePeerUid === peerUid;
                    return (
                      <div
                        key={f.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-colors ${
                          selected
                            ? 'border-accent bg-deep'
                            : 'border-line-subtle bg-elevated'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarIcon avatarId={peer?.avatarId ?? 'moon'} size={18} className="text-accent-bright" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-ink truncate">
                              {peer?.name ?? 'Jugador'}
                            </div>
                            <div className="font-mono-num text-[11px] text-muted">
                              {peer?.friendCode}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActivePeerUid(peerUid)}
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface hover:border-secondary px-2.5 py-1.5 text-xs font-medium text-ink cursor-pointer"
                          >
                            <MessageSquare size={13} />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFriendship(f.id)}
                            className="rounded-lg p-1.5 text-muted hover:text-danger cursor-pointer"
                            aria-label="Eliminar amigo"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {outgoing.length > 0 && (
                <p className="mt-4 border-t border-line-subtle pt-3 text-xs text-muted">
                  {outgoing.length} solicitud(es) enviada(s) pendientes.
                </p>
              )}
            </section>
          </div>

          {/* Direct Chat (tall desktop split pane) */}
          <section className="lg:col-span-7 rounded-2xl border border-line bg-surface p-5 flex flex-col min-h-[380px] lg:min-h-[540px] theme-shadow">
            <h2 className="font-display text-base font-bold text-ink mb-3">
              {activePeerProfile ? `Chat con ${activePeerProfile.name}` : 'Chat directo'}
            </h2>

            {!activePeerUid ? (
              <div className="flex-1 flex items-center justify-center text-center text-xs text-muted">
                Selecciona un amigo para abrir la conversación.
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto space-y-2 max-h-[380px] lg:max-h-[440px] pr-1">
                  {directMessages.length === 0 ? (
                    <p className="text-xs text-muted text-center py-8">Inicia la conversación.</p>
                  ) : (
                    directMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          m.senderUid === profile.uid
                            ? 'border-accent/40 bg-deep ml-8'
                            : 'border-line-subtle bg-elevated mr-8'
                        }`}
                      >
                        <div className="text-ink break-words">{m.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendDirect} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    maxLength={240}
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="Escribe un mensaje..."
                    className="flex-1 rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent hover:bg-accent-bright text-accent-fg cursor-pointer"
                    aria-label="Enviar"
                  >
                    <Send size={16} />
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
