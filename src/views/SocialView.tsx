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
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 pb-28 pt-6 space-y-4">
      <header>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">Social</h1>
        <p className="mt-1 text-sm text-[#9490A8]">
          Agrega amigos con su código de 8 caracteres y chatea en vivo.
        </p>
      </header>

      {!isFirebaseConfigured ? (
        <FirebaseSetupNotice />
      ) : !isSignedIn ? (
        <div className="rounded-2xl border border-[#342F4C] bg-[#161421] p-6 text-center">
          <p className="text-sm text-[#9490A8]">Inicia sesión con Google para ver tus amigos y mensajes directos.</p>
          <button
            type="button"
            onClick={onSignInRequest}
            className="mt-4 rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Iniciar sesión con Google
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-4">
            {/* Search by friendCode */}
            <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
              <h2 className="font-display text-base font-bold text-white">Buscar jugador</h2>
              <form onSubmit={handleSearch} className="mt-3 flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="Código de 8 caracteres"
                  className="flex-1 rounded-xl border border-[#342F4C] bg-[#0B0A10] px-3.5 py-2.5 font-mono-num text-sm tracking-wider text-white placeholder-[#9490A8] focus:border-[#06B6D4] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching || searchCode.length < 4}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#06B6D4] hover:bg-[#22D3EE] disabled:opacity-45 px-4 py-2.5 text-xs font-bold text-[#0B0A10] cursor-pointer"
                >
                  <Search size={15} />
                  <span>Buscar</span>
                </button>
              </form>

              {searchMsg && <p className="mt-3 text-xs text-[#9490A8]">{searchMsg}</p>}

              {searchResult && (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#342F4C] bg-[#1D1A2B] p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarIcon avatarId={searchResult.avatarId} size={20} className="text-[#9D6BFF]" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{searchResult.displayName}</div>
                      <div className="font-mono-num text-xs text-[#9490A8]">
                        {searchResult.friendCode} · {searchResult.trophiesCount} trofeos
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddFriend(searchResult)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#9D6BFF] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <UserPlus size={14} />
                    <span>Agregar</span>
                  </button>
                </div>
              )}
            </section>

            {/* Incoming requests */}
            {incoming.length > 0 && (
              <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5 space-y-2.5">
                <h2 className="font-display text-sm font-bold text-white">Solicitudes recibidas</h2>
                {incoming.map((f) => {
                  const peerUid = f.memberUids.find((u) => u !== profile.uid) ?? '';
                  const peer = f.profiles[peerUid];
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-xl border border-[#262238] bg-[#1D1A2B] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarIcon avatarId={peer?.avatarId ?? 'moon'} size={18} className="text-[#06B6D4]" />
                        <span className="text-sm text-white truncate">{peer?.name ?? 'Jugador'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => acceptFriendRequest(f.id)}
                          className="rounded-lg bg-[#10B981] p-1.5 text-[#0B0A10] cursor-pointer"
                          aria-label="Aceptar"
                        >
                          <Check size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFriendship(f.id)}
                          className="rounded-lg bg-[#331822] p-1.5 text-[#EF4444] cursor-pointer"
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
            <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
              <h2 className="font-display text-base font-bold text-white mb-3">
                Amigos <span className="font-mono-num text-[#9490A8]">{accepted.length}</span>
              </h2>
              {accepted.length === 0 ? (
                <p className="text-xs text-[#9490A8]">
                  Tu lista de amigos está vacía. Comparte tu código{' '}
                  <span className="font-mono-num text-white">{profile.friendCode ?? ''}</span>.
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
                            ? 'border-[#7C3AED] bg-[#1F1C2E]'
                            : 'border-[#262238] bg-[#1D1A2B]'
                        }`}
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
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActivePeerUid(peerUid)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#342F4C] bg-[#161421] hover:border-[#06B6D4] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                          >
                            <MessageSquare size={13} />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFriendship(f.id)}
                            className="rounded-lg p-1.5 text-[#9490A8] hover:text-[#EF4444] cursor-pointer"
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
                <p className="mt-4 border-t border-[#262238] pt-3 text-xs text-[#9490A8]">
                  {outgoing.length} solicitud(es) enviada(s) pendientes.
                </p>
              )}
            </section>
          </div>

          {/* Direct Chat */}
          <section className="lg:col-span-6 rounded-2xl border border-[#342F4C] bg-[#161421] p-5 flex flex-col min-h-[380px]">
            <h2 className="font-display text-base font-bold text-white mb-3">
              {activePeerProfile ? `Chat con ${activePeerProfile.name}` : 'Chat directo'}
            </h2>

            {!activePeerUid ? (
              <div className="flex-1 flex items-center justify-center text-center text-xs text-[#9490A8]">
                Selecciona un amigo para abrir la conversación.
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto space-y-2 max-h-[360px] pr-1">
                  {directMessages.length === 0 ? (
                    <p className="text-xs text-[#9490A8] text-center py-8">Inicia la conversación.</p>
                  ) : (
                    directMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          m.senderUid === profile.uid
                            ? 'border-[#7C3AED]/40 bg-[#1F1C2E] ml-8'
                            : 'border-[#262238] bg-[#0B0A10] mr-8'
                        }`}
                      >
                        <div className="text-white break-words">{m.text}</div>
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
                    className="flex-1 rounded-xl border border-[#342F4C] bg-[#0B0A10] px-3.5 py-2.5 text-xs text-white placeholder-[#9490A8] focus:border-[#7C3AED] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] text-white cursor-pointer"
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
