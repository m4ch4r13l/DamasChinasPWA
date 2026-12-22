import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, Globe, Palette, User, Users } from 'lucide-react';
import { AvatarIcon } from './components/AvatarIcon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { isFirebaseConfigured } from './firebase';
import { PRESENCE_HEARTBEAT_MS, UI_THEMES } from './game/constants';
import {
  checkGoogleRedirectResult,
  heartbeatRoomPresence,
  loadLocalProfile,
  markRoomPresenceInactive,
  resignOnlineRoom,
  saveLocalProfile,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  subscribeFriendships,
  subscribeIncomingInvites,
  subscribeRoom,
  subscribeUserProfile,
  syncUserOnLogin,
  updateUserProfileFields,
} from './services/firebaseService';
import type {
  EloSettlementResult,
  FriendshipDoc,
  LocalGameConfig,
  MatchInviteDoc,
  OnlineRoom,
  UserProfile,
} from './types/game';
import { AppearanceView } from './views/AppearanceView';
import {
  GameView,
  clearSavedLocalMatch,
  loadSavedLocalMatch,
  type LocalMatchState,
} from './views/GameView';
import { HomeView } from './views/HomeView';
import { LobbyView } from './views/LobbyView';
import { ProfileView } from './views/ProfileView';
import { SocialView } from './views/SocialView';
import { WaitingRoomView } from './views/WaitingRoomView';

type ActiveTab = 'play' | 'social' | 'appearance' | 'profile';
type Screen = 'tabs' | 'lobby' | 'waiting' | 'game';

interface ParsedRoute {
  screen: Screen;
  tab: ActiveTab;
  roomCode: string | null;
  isLocalGame: boolean;
}

const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;

function parseHashRoute(rawHash: string): ParsedRoute {
  const cleaned = rawHash.replace(/^#\/?/, '').trim();
  if (!cleaned) return { screen: 'tabs', tab: 'play', roomCode: null, isLocalGame: false };

  const parts = cleaned.split('/').filter(Boolean);
  const head = (parts[0] ?? '').toLowerCase();
  const arg = (parts[1] ?? '').toUpperCase();

  if (head === 'social') return { screen: 'tabs', tab: 'social', roomCode: null, isLocalGame: false };
  if (head === 'apariencia' || head === 'appearance') {
    return { screen: 'tabs', tab: 'appearance', roomCode: null, isLocalGame: false };
  }
  if (head === 'perfil' || head === 'profile') {
    return { screen: 'tabs', tab: 'profile', roomCode: null, isLocalGame: false };
  }
  if (head === 'online' || head === 'lobby') {
    return { screen: 'lobby', tab: 'play', roomCode: null, isLocalGame: false };
  }
  if ((head === 'sala' || head === 'waiting') && ROOM_CODE_RE.test(arg)) {
    return { screen: 'waiting', tab: 'play', roomCode: arg, isLocalGame: false };
  }
  if ((head === 'partida' || head === 'game') && ROOM_CODE_RE.test(arg)) {
    return { screen: 'game', tab: 'play', roomCode: arg, isLocalGame: false };
  }
  if (head === 'local') {
    return { screen: 'game', tab: 'play', roomCode: null, isLocalGame: true };
  }
  return { screen: 'tabs', tab: 'play', roomCode: null, isLocalGame: false };
}

function buildHashPath(screen: Screen, tab: ActiveTab, roomCode: string | null, isLocalGame: boolean): string {
  if (screen === 'lobby') return '#/online';
  if (screen === 'waiting' && roomCode) return `#/sala/${roomCode}`;
  if (screen === 'game' && roomCode) return `#/partida/${roomCode}`;
  if (screen === 'game' && isLocalGame) return '#/local';
  if (tab === 'social') return '#/social';
  if (tab === 'appearance') return '#/apariencia';
  if (tab === 'profile') return '#/perfil';
  return '#/';
}

export default function App() {
  const initialRouteRef = useRef<ParsedRoute | null>(null);
  const initialLocalRef = useRef<ReturnType<typeof loadSavedLocalMatch> | undefined>(undefined);
  if (!initialRouteRef.current) {
    initialRouteRef.current = parseHashRoute(
      typeof window !== 'undefined' ? window.location.hash : '',
    );
  }
  if (initialLocalRef.current === undefined) {
    initialLocalRef.current = initialRouteRef.current.isLocalGame ? loadSavedLocalMatch() : null;
  }

  const initRoute = initialRouteRef.current;
  const initSavedLocal = initialLocalRef.current;
  const canRestoreLocal = initRoute.isLocalGame && Boolean(initSavedLocal);

  const [profile, setProfile] = useState<UserProfile>(() => loadLocalProfile());
  const [activeTab, setActiveTab] = useState<ActiveTab>(initRoute.tab);
  const [screen, setScreen] = useState<Screen>(
    initRoute.isLocalGame && !canRestoreLocal ? 'tabs' : initRoute.screen,
  );
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);

  const [isSignedIn, setIsSignedIn] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<MatchInviteDoc[]>([]);

  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(initRoute.roomCode);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoom | null>(null);
  const [localConfig, setLocalConfig] = useState<LocalGameConfig | null>(
    canRestoreLocal ? initSavedLocal!.config : null,
  );
  const [restoredLocalState, setRestoredLocalState] = useState<LocalMatchState | null>(
    canRestoreLocal ? initSavedLocal!.state : null,
  );
  const skipPresenceCleanupForRef = useRef<string | null>(null);
  const applyingHashChangeRef = useRef(false);

  // Keep browser URL hash synchronized with current view so reloading stays on the same screen
  useEffect(() => {
    if (applyingHashChangeRef.current) {
      applyingHashChangeRef.current = false;
      return;
    }
    const targetHash = buildHashPath(
      screen,
      activeTab,
      activeRoomCode,
      Boolean(localConfig) && !activeRoomCode,
    );
    if (window.location.hash !== targetHash) {
      const replace =
        (targetHash.startsWith('#/partida/') && window.location.hash.startsWith('#/sala/')) ||
        (targetHash.startsWith('#/sala/') && window.location.hash.startsWith('#/partida/'));
      if (replace) {
        window.history.replaceState(null, '', targetHash);
      } else {
        window.location.hash = targetHash;
      }
    }
  }, [screen, activeTab, activeRoomCode, localConfig]);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute(window.location.hash);
      applyingHashChangeRef.current = true;
      if (parsed.roomCode) {
        setLocalConfig(null);
        setRestoredLocalState(null);
        setActiveRoomCode(parsed.roomCode);
        setScreen(parsed.screen);
      } else if (parsed.isLocalGame) {
        const saved = loadSavedLocalMatch();
        if (saved) {
          setActiveRoomCode(null);
          setOnlineRoom(null);
          setLocalConfig(saved.config);
          setRestoredLocalState(saved.state);
          setScreen('game');
        } else {
          setScreen('tabs');
          setActiveTab('play');
        }
      } else {
        if (activeRoomCode) {
          skipPresenceCleanupForRef.current = activeRoomCode;
        }
        setActiveRoomCode(null);
        setOnlineRoom(null);
        setLocalConfig(null);
        setRestoredLocalState(null);
        setActiveTab(parsed.tab);
        setScreen(parsed.screen);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [activeRoomCode]);

  // Sync UI theme attribute and browser chrome theme-color meta tag
  useEffect(() => {
    document.documentElement.setAttribute('data-ui-theme', profile.uiTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    const themeInfo = UI_THEMES.find((t) => t.id === profile.uiTheme);
    if (meta && themeInfo) {
      meta.setAttribute('content', themeInfo.themeColor);
    }
  }, [profile.uiTheme]);

  // Handle Google Redirect result (key for iPhone Safari PWA) + Auth state listener
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    checkGoogleRedirectResult().catch(() => {});

    const unsub = subscribeAuthState(async (fbUser) => {
      setAuthReady(true);
      if (fbUser) {
        setIsSignedIn(true);
        setUserEmail(fbUser.email);
        setAuthError(null);
        setProfile((prev) => ({
          ...prev,
          uid: fbUser.uid,
          displayName:
            prev.displayName === 'Jugador' && fbUser.displayName
              ? fbUser.displayName.slice(0, 18)
              : prev.displayName,
        }));
        try {
          const { profile: synced, warning } = await syncUserOnLogin(fbUser, loadLocalProfile());
          setProfile(synced);
          if (warning) {
            setAuthError(warning);
          }
        } catch (err: unknown) {
          setAuthError(err instanceof Error ? err.message : 'Error sincronizando perfil.');
        }
      } else {
        setIsSignedIn(false);
        setUserEmail(null);
        setFriendships([]);
        setIncomingInvites([]);
      }
    });

    return () => unsub();
  }, []);

  // Subscribe live profile, friendships, and match invites while signed in
  useEffect(() => {
    if (!isFirebaseConfigured || !isSignedIn || profile.uid === 'local') return;

    const unsubUser = subscribeUserProfile(profile.uid, (partial) => {
      setProfile((prev) => {
        const next = { ...prev, ...partial, uid: prev.uid, friendCode: prev.friendCode };
        saveLocalProfile(next);
        return next;
      });
    });
    const unsubFriends = subscribeFriendships(profile.uid, setFriendships);
    const unsubInvites = subscribeIncomingInvites(profile.uid, setIncomingInvites);

    return () => {
      unsubUser();
      unsubFriends();
      unsubInvites();
    };
  }, [isSignedIn, profile.uid]);

  // Subscribe active online room
  useEffect(() => {
    if (!activeRoomCode || !isSignedIn) return;
    const unsub = subscribeRoom(
      activeRoomCode,
      (room) => {
        if (!room) {
          skipPresenceCleanupForRef.current = activeRoomCode;
          setOnlineRoom(null);
          setActiveRoomCode(null);
          setScreen('lobby');
          return;
        }
        setOnlineRoom(room);
        if (room.status === 'waiting') {
          setScreen('waiting');
        } else {
          setScreen('game');
        }
      },
      (err) => {
        if (err.code === 'permission-denied') {
          skipPresenceCleanupForRef.current = activeRoomCode;
          setOnlineRoom(null);
          setActiveRoomCode(null);
          setScreen('lobby');
        }
      },
    );
    return () => unsub();
  }, [activeRoomCode, isSignedIn]);

  // Room presence heartbeat every 15s (45s grace window on reader side)
  useEffect(() => {
    if (!activeRoomCode || !isSignedIn || profile.uid === 'local') return;
    heartbeatRoomPresence(activeRoomCode, profile.uid);
    const id = window.setInterval(() => {
      heartbeatRoomPresence(activeRoomCode, profile.uid);
    }, PRESENCE_HEARTBEAT_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        heartbeatRoomPresence(activeRoomCode, profile.uid);
      } else {
        markRoomPresenceInactive(activeRoomCode, profile.uid);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      if (skipPresenceCleanupForRef.current === activeRoomCode) {
        skipPresenceCleanupForRef.current = null;
        return;
      }
      markRoomPresenceInactive(activeRoomCode, profile.uid);
    };
  }, [activeRoomCode, isSignedIn, profile.uid]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutGoogle();
      setActiveRoomCode(null);
      setOnlineRoom(null);
      setProfile((prev) => {
        const next = { ...prev, uid: 'local', friendCode: undefined };
        saveLocalProfile(next);
        return next;
      });
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleUpdateProfile = useCallback(
    (partial: Partial<UserProfile>) => {
      setProfile((prev) => {
        const next = { ...prev, ...partial };
        saveLocalProfile(next);
        if (isSignedIn && prev.uid !== 'local') {
          updateUserProfileFields(prev.uid, partial).catch(() => {});
        }
        return next;
      });
    },
    [isSignedIn],
  );

  const handleEnterRoom = useCallback((room: OnlineRoom) => {
    clearSavedLocalMatch();
    setLocalConfig(null);
    setRestoredLocalState(null);
    setOnlineRoom(room);
    setActiveRoomCode(room.roomCode);
    setScreen(room.status === 'waiting' ? 'waiting' : 'game');
  }, []);

  const handleStartLocalGame = useCallback((config: LocalGameConfig) => {
    clearSavedLocalMatch();
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setLocalConfig(config);
    setRestoredLocalState(null);
    setScreen('game');
  }, []);

  const handleExitGameOrRoom = useCallback(() => {
    clearSavedLocalMatch();
    if (activeRoomCode && profile.uid !== 'local') {
      markRoomPresenceInactive(activeRoomCode, profile.uid);
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setLocalConfig(null);
    setRestoredLocalState(null);
    setScreen('tabs');
  }, [activeRoomCode, profile.uid]);

  const handleLeaveWaitingRoom = useCallback(() => {
    const code = activeRoomCode;
    if (code) {
      skipPresenceCleanupForRef.current = code;
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setLocalConfig(null);
    setScreen('lobby');
    if (code && profile.uid !== 'local') {
      // Wait a tick so room & message snapshot listeners unmount before delete/leave fires
      window.setTimeout(() => {
        resignOnlineRoom(code, profile.uid).catch(() => {});
      }, 0);
    }
  }, [activeRoomCode, profile.uid]);

  const handleProfileDeltaApplied = useCallback((res: EloSettlementResult) => {
    setProfile((prev) => {
      const next: UserProfile =
        res.modeGroup === 'arcane'
          ? {
              ...prev,
              eloArcane: res.afterElo,
              gamesArcane: res.afterGames,
              trophiesCount: prev.trophiesCount + (res.isWinner ? 1 : 0),
            }
          : {
              ...prev,
              eloClassic: res.afterElo,
              gamesClassic: res.afterGames,
              trophiesCount: prev.trophiesCount + (res.isWinner ? 1 : 0),
            };
      saveLocalProfile(next);
      return next;
    });
  }, []);

  const showMobileBottomNav = screen === 'tabs';
  const showDesktopSidebar = screen !== 'game';
  const pendingSocialCount =
    friendships.filter((f) => f.status === 'pending' && f.requesterUid !== profile.uid).length +
    incomingInvites.length;

  const navItems = [
    { id: 'play', label: 'Jugar', icon: Gamepad2 },
    { id: 'social', label: 'Social', icon: Users },
    { id: 'appearance', label: 'Apariencia', icon: Palette },
    { id: 'profile', label: 'Perfil', icon: User },
  ] as const;

  return (
    <div className="min-h-dvh bg-app text-ink pt-safe pl-safe pr-safe flex flex-col lg:flex-row">
      <OfflineIndicator />

      {/* Desktop Left Navigation Sidebar */}
      {showDesktopSidebar && (
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh border-r border-line-subtle bg-nav backdrop-blur-md p-4">
          <button
            type="button"
            onClick={() => {
              setScreen('tabs');
              setActiveTab('play');
            }}
            className="flex items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-elevated/70 transition-colors cursor-pointer"
          >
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
                <circle cx="18" cy="18" r="3.4" fill="var(--text-primary)" opacity="0.92" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-display text-lg font-extrabold tracking-tight text-ink truncate leading-tight">
                Damas Arcanas
              </div>
              <div className="text-[11px] text-muted truncate">Escritorio · Online</div>
            </div>
          </button>

          <nav aria-label="Navegación de escritorio" className="mt-6 space-y-1.5 flex-1">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = screen === 'tabs' && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setScreen('tabs');
                    setActiveTab(id);
                  }}
                  className={`relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent text-accent-fg accent-shadow'
                      : 'text-muted hover:bg-elevated hover:text-ink'
                  }`}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                  {id === 'social' && pendingSocialCount > 0 && (
                    <span
                      className={`ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 font-mono-num text-[11px] font-bold ${
                        active
                          ? 'bg-surface text-ink'
                          : 'bg-secondary text-secondary-fg'
                      }`}
                    >
                      {pendingSocialCount}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-4 mt-4 border-t border-line-subtle">
              <button
                type="button"
                onClick={() => setScreen('lobby')}
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  screen === 'lobby' || screen === 'waiting'
                    ? 'border-accent bg-deep text-ink'
                    : 'border-line bg-surface text-ink hover:border-accent'
                }`}
              >
                <Globe size={18} className="text-accent-bright" />
                <span>Sala Online</span>
              </button>
            </div>
          </nav>

          <div className="mt-auto space-y-2.5 pt-4 border-t border-line-subtle">
            <div className="px-1">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => {
                setScreen('tabs');
                setActiveTab('profile');
              }}
              className="flex w-full items-center gap-2.5 rounded-xl border border-line-subtle bg-surface hover:border-accent px-3 py-2.5 text-left transition-colors cursor-pointer"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-deep">
                <AvatarIcon avatarId={profile.avatarId} size={18} className="text-accent-bright" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-ink truncate">{profile.displayName}</div>
                <div className="text-[11px] text-muted font-mono-num">
                  Elo {profile.eloClassic}
                </div>
              </div>
            </button>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        {screen === 'tabs' && activeTab === 'play' && (
          <HomeView
            profile={profile}
            isSignedIn={isSignedIn}
            onEnterOnline={() => setScreen('lobby')}
            onStartLocalGame={handleStartLocalGame}
            onOpenProfile={() => setActiveTab('profile')}
          />
        )}

        {screen === 'tabs' && activeTab === 'social' && (
          <SocialView
            profile={profile}
            isFirebaseConfigured={isFirebaseConfigured}
            isSignedIn={isSignedIn}
            friendships={friendships}
            onSignInRequest={handleSignIn}
          />
        )}

        {screen === 'tabs' && activeTab === 'appearance' && (
          <AppearanceView profile={profile} onUpdate={handleUpdateProfile} />
        )}

        {screen === 'tabs' && activeTab === 'profile' && (
          <ProfileView
            profile={profile}
            isFirebaseConfigured={isFirebaseConfigured}
            isSignedIn={isSignedIn}
            userEmail={userEmail}
            authBusy={authBusy}
            authError={authError}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onUpdateProfile={handleUpdateProfile}
          />
        )}

        {screen === 'lobby' && (
          <LobbyView
            profile={profile}
            isFirebaseConfigured={isFirebaseConfigured}
            isSignedIn={isSignedIn}
            friendships={friendships}
            incomingInvites={incomingInvites}
            onBack={() => setScreen('tabs')}
            onSignInRequest={handleSignIn}
            onEnterRoom={handleEnterRoom}
            onOpenSocial={() => {
              setScreen('tabs');
              setActiveTab('social');
            }}
          />
        )}

        {(screen === 'waiting' || screen === 'game') && activeRoomCode && !onlineRoom && (
          <div className="min-h-dvh flex items-center justify-center p-6">
            <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-center theme-shadow space-y-4">
              {!(authReady && !isSignedIn) && (
                <div className="mx-auto h-10 w-10 rounded-full border-2 border-accent border-t-transparent animate-spin" />
              )}
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  {authReady && !isSignedIn
                    ? `Sala ${activeRoomCode}`
                    : `Reconectando a sala ${activeRoomCode}...`}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {authReady && !isSignedIn
                    ? 'Inicia sesión con Google para reconectarte a esta partida online.'
                    : 'Recuperando el estado actual de la partida.'}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {authReady && !isSignedIn && (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={authBusy}
                    className="w-full rounded-xl bg-accent py-2.5 text-xs font-semibold text-accent-fg cursor-pointer disabled:opacity-50"
                  >
                    {authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExitGameOrRoom}
                  className="w-full rounded-xl border border-line bg-elevated py-2.5 text-xs font-semibold text-ink cursor-pointer"
                >
                  Volver al inicio
                </button>
              </div>
            </div>
          </div>
        )}

        {screen === 'waiting' && onlineRoom && (
          <WaitingRoomView
            room={onlineRoom}
            profile={profile}
            friendships={friendships}
            onLeave={handleLeaveWaitingRoom}
          />
        )}

        {screen === 'game' && (onlineRoom || localConfig) && (
          <GameView
            profile={profile}
            onlineRoom={onlineRoom}
            localConfig={localConfig}
            initialLocalState={restoredLocalState}
            onExit={handleExitGameOrRoom}
            onEnterNewOnlineRoom={handleEnterRoom}
            onProfileDeltaApplied={handleProfileDeltaApplied}
            onUpdateProfile={handleUpdateProfile}
          />
        )}
      </div>

      {/* Floating Bottom Navigation Bar (Mobile / Tablet only) */}
      {showMobileBottomNav && (
        <nav
          aria-label="Navegación principal"
          className="lg:hidden fixed left-1/2 -translate-x-1/2 z-40 bottom-nav-safe w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-line bg-nav backdrop-blur-md theme-shadow p-1.5 grid grid-cols-4 gap-1"
        >
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center rounded-xl py-2 min-h-[48px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-deep text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon size={19} className={active ? 'text-accent-bright' : ''} />
                <span className="mt-1 text-[11px] font-semibold leading-none whitespace-nowrap">
                  {label}
                </span>
                {id === 'social' && pendingSocialCount > 0 && (
                  <span className="absolute top-1.5 right-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-secondary px-1 font-mono-num text-[10px] font-bold text-secondary-fg">
                    {pendingSocialCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
