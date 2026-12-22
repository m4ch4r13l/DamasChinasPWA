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
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pb-28 lg:pb-10 pt-5 sm:pt-7 lg:pt-8 space-y-5">
      <header>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink">Perfil</h1>
        <p className="mt-1 text-sm text-muted">
          Sincroniza tu cuenta, rango Elo y avatar con la aplicación de Android.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Google Account section */}
        <section className="lg:col-span-6 rounded-2xl border border-line bg-surface p-5 theme-shadow">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-deep">
                <AvatarIcon avatarId={profile.avatarId} size={24} className="text-accent-bright" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-ink">Cuenta de Google</h2>
                <p className="text-xs text-muted truncate">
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
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-elevated hover:border-danger hover:text-danger px-4 py-2.5 text-sm font-semibold text-ink transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut size={16} />
                <span>Cerrar sesión</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy || !isFirebaseConfigured}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-bright disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-accent-fg accent-shadow transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn size={16} />
                <span>{authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
              </button>
            )}
          </div>

          {authError && (
            <div className="mt-3 rounded-xl border border-danger/40 bg-danger-bg px-3.5 py-2.5 text-xs text-danger-ink">
              {authError}
            </div>
          )}

          {profile.friendCode && (
            <div className="mt-4 flex items-center justify-between border-t border-line-subtle pt-4">
              <div>
                <span className="text-xs text-muted">Código de amigo</span>
                <div className="font-mono-num text-lg font-bold tracking-wider text-ink">
                  {profile.friendCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyFriendCode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-elevated hover:border-secondary px-3.5 py-2 text-xs font-semibold text-ink cursor-pointer"
              >
                {copiedCode ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
          )}
        </section>

        {/* Elo Rating section */}
        <section className="lg:col-span-6 rounded-2xl border border-line bg-surface p-5 theme-shadow">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-ink">Clasificación Elo</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted">
              <Trophy size={14} className="text-[#F5B942]" />
              <span className="font-mono-num font-semibold text-ink">{profile.trophiesCount}</span> trofeos
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-line-subtle bg-elevated p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Clásico / Tiempo</span>
                <span className="font-semibold" style={{ color: classicRank.color }}>
                  {classicRank.name}
                </span>
              </div>
              <div className="mt-2 font-mono-num text-3xl font-bold text-ink">
                {profile.eloClassic}
              </div>
              <div className="mt-1 text-xs text-muted font-mono-num">
                {profile.gamesClassic} partidas clasificatorias
              </div>
            </div>

            <div className="rounded-xl border border-line-subtle bg-elevated p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Arcano</span>
                <span className="font-semibold" style={{ color: arcaneRank.color }}>
                  {arcaneRank.name}
                </span>
              </div>
              <div className="mt-2 font-mono-num text-3xl font-bold text-ink">
                {profile.eloArcane}
              </div>
              <div className="mt-1 text-xs text-muted font-mono-num">
                {profile.gamesArcane} partidas clasificatorias
              </div>
            </div>
          </div>
        </section>
      </div>

      {!isFirebaseConfigured && <FirebaseSetupNotice compact />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Player name */}
        <section className="lg:col-span-5 rounded-2xl border border-line bg-surface p-5 theme-shadow">
          <h2 className="font-display text-base font-bold text-ink">Nombre de jugador</h2>
          <p className="mt-0.5 text-xs text-muted">Visible en salas online y en tu perfil de Android.</p>
          <form onSubmit={handleSaveName} className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={18}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Tu nombre (1–18 caracteres)"
              className="flex-1 rounded-xl border border-line bg-elevated px-4 py-2.5 text-sm text-ink placeholder-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-accent hover:bg-accent-bright px-5 py-2.5 text-sm font-semibold text-accent-fg transition-colors cursor-pointer whitespace-nowrap"
            >
              {savedFlag ? 'Guardado' : 'Guardar'}
            </button>
          </form>
        </section>

        {/* Avatar picker */}
        <section className="lg:col-span-7 rounded-2xl border border-line bg-surface p-5 theme-shadow">
          <h2 className="font-display text-base font-bold text-ink">Elige tu avatar</h2>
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
                      ? 'border-accent bg-deep text-ink ring-1 ring-accent/35'
                      : 'border-line-subtle bg-elevated text-muted hover:border-line hover:text-ink'
                  }`}
                >
                  <AvatarIcon avatarId={id} size={22} className={active ? 'text-accent-bright' : ''} />
                  <span className="text-[11px] font-medium truncate max-w-full">{AVATAR_LABELS[id]}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
