import React, { useEffect, useState } from 'react';
import { Copy, Check, LogIn, LogOut, Trophy } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { FirebaseSetupNotice } from '../components/FirebaseSetupNotice';
import {
  AVATAR_IDS,
  AVATAR_LABELS,
  getEloRank,
  sanitizeDisplayName,
} from '../game/constants';
import type { AvatarId, UserProfile } from '../types/game';

interface ProfileViewProps {
  profile: UserProfile;
  isFirebaseConfigured: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  authBusy: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateProfile: (partial: Partial<UserProfile>) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isFirebaseConfigured,
  isSignedIn,
  userEmail,
  authBusy,
  authError,
  onSignIn,
  onSignOut,
  onUpdateProfile,
}) => {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [savedFlag, setSavedFlag] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    setNameInput(profile.displayName);
  }, [profile.displayName]);

  const classicRank = getEloRank(profile.eloClassic);
  const arcaneRank = getEloRank(profile.eloArcane);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeDisplayName(nameInput);
    setNameInput(cleaned);
    onUpdateProfile({ displayName: cleaned });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleCopyFriendCode = async () => {
    if (!profile.friendCode) return;
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 pb-28 pt-6 space-y-4">
      <header className="mb-2">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">Perfil</h1>
        <p className="mt-1 text-sm text-[#9490A8]">
          Sincroniza tu cuenta, rango Elo y avatar con la aplicación de Android.
        </p>
      </header>

      {/* Google Account section */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#342F4C] bg-[#1F1C2E]">
              <AvatarIcon avatarId={profile.avatarId} size={24} className="text-[#9D6BFF]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white">Cuenta de Google</h2>
              <p className="text-xs text-[#9490A8] truncate">
                {isSignedIn
                  ? userEmail ?? 'Sesión activa'
                  : 'Inicia sesión para jugar salas online y guardar tu Elo.'}
              </p>
            </div>
          </div>

          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#342F4C] bg-[#1D1A2B] hover:border-[#EF4444] hover:text-[#EF4444] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut size={16} />
              <span>Cerrar sesión de Google</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy || !isFirebaseConfigured}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn size={16} />
              <span>{authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
            </button>
          )}
        </div>

        {authError && (
          <div className="mt-3 rounded-xl border border-[#EF4444]/40 bg-[#331822] px-3.5 py-2.5 text-xs text-white">
            {authError}
          </div>
        )}

        {profile.friendCode && (
          <div className="mt-4 flex items-center justify-between border-t border-[#262238] pt-4">
            <div>
              <span className="text-xs text-[#9490A8]">Código de amigo</span>
              <div className="font-mono-num text-lg font-bold tracking-wider text-white">
                {profile.friendCode}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyFriendCode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#342F4C] bg-[#1D1A2B] hover:border-[#06B6D4] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {copiedCode ? <Check size={14} className="text-[#10B981]" /> : <Copy size={14} />}
              <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        )}
      </section>

      {!isFirebaseConfigured && <FirebaseSetupNotice compact />}

      {/* Elo Rating section */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-white">Clasificación Elo</h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#9490A8]">
            <Trophy size={14} className="text-[#F5B942]" />
            <span className="font-mono-num text-white">{profile.trophiesCount}</span> trofeos
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="rounded-xl border border-[#262238] bg-[#1D1A2B] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9490A8]">Clásico / Tiempo</span>
              <span className="font-semibold" style={{ color: classicRank.color }}>
                {classicRank.name}
              </span>
            </div>
            <div className="mt-2 font-mono-num text-3xl font-bold text-white">
              {profile.eloClassic}
            </div>
            <div className="mt-1 text-xs text-[#9490A8] font-mono-num">
              {profile.gamesClassic} partidas clasificatorias
            </div>
          </div>

          <div className="rounded-xl border border-[#262238] bg-[#1D1A2B] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9490A8]">Arcano</span>
              <span className="font-semibold" style={{ color: arcaneRank.color }}>
                {arcaneRank.name}
              </span>
            </div>
            <div className="mt-2 font-mono-num text-3xl font-bold text-white">
              {profile.eloArcane}
            </div>
            <div className="mt-1 text-xs text-[#9490A8] font-mono-num">
              {profile.gamesArcane} partidas clasificatorias
            </div>
          </div>
        </div>
      </section>

      {/* Player name */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
        <h2 className="font-display text-base font-bold text-white">Nombre de jugador</h2>
        <form onSubmit={handleSaveName} className="mt-3 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            maxLength={18}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Tu nombre (1–18 caracteres)"
            className="flex-1 rounded-xl border border-[#342F4C] bg-[#0B0A10] px-4 py-2.5 text-sm text-white placeholder-[#9490A8] focus:border-[#7C3AED] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#7C3AED] hover:bg-[#9D6BFF] px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {savedFlag ? 'Guardado' : 'Guardar nombre'}
          </button>
        </form>
      </section>

      {/* Avatar picker */}
      <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-5">
        <h2 className="font-display text-base font-bold text-white">Elige tu avatar</h2>
        <div className="mt-3 grid grid-cols-5 gap-2.5">
          {AVATAR_IDS.map((id: AvatarId) => {
            const active = profile.avatarId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateProfile({ avatarId: id })}
                className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 px-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#7C3AED] bg-[#1F1C2E] text-white'
                    : 'border-[#262238] bg-[#0B0A10] text-[#9490A8] hover:border-[#342F4C] hover:text-white'
                }`}
              >
                <AvatarIcon avatarId={id} size={22} className={active ? 'text-[#9D6BFF]' : ''} />
                <span className="text-[11px] font-medium truncate max-w-full">{AVATAR_LABELS[id]}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
