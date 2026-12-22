import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, Palette, User, Users } from 'lucide-react';
import { OfflineIndicator } from './components/OfflineIndicator';
import { isFirebaseConfigured } from './firebase';
import { PRESENCE_HEARTBEAT_MS } from './game/constants';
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
import { GameView } from './views/GameView';
import { HomeView } from './views/HomeView';
import { LobbyView } from './views/LobbyView';
import { ProfileView } from './views/ProfileView';
import { SocialView } from './views/SocialView';
import { WaitingRoomView } from './views/WaitingRoomView';

type ActiveTab = 'play' | 'social' | 'appearance' | 'profile';
type Screen = 'tabs' | 'lobby' | 'waiting' | 'game';

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => loadLocalProfile());
  const [activeTab, setActiveTab] = useState<ActiveTab>('play');
  const [screen, setScreen] = useState<Screen>('tabs');

  const [isSignedIn, setIsSignedIn] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<MatchInviteDoc[]>([]);

  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoom | null>(null);
  const [localConfig, setLocalConfig] = useState<LocalGameConfig | null>(null);
  const skipPresenceCleanupForRef = useRef<string | null>(null);

  // Sync UI theme attribute on documentElement
  useEffect(() => {
    document.documentElement.setAttribute('data-ui-theme', profile.uiTheme);
  }, [profile.uiTheme]);

  // Handle Google Redirect result (key for iPhone Safari PWA) + Auth state listener
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    checkGoogleRedirectResult().catch(() => {});

    const unsub = subscribeAuthState(async (fbUser) => {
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
    setLocalConfig(null);
    setOnlineRoom(room);
    setActiveRoomCode(room.roomCode);
    setScreen(room.status === 'waiting' ? 'waiting' : 'game');
  }, []);

  const handleStartLocalGame = useCallback((config: LocalGameConfig) => {
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setLocalConfig(config);
    setScreen('game');
  }, []);

  const handleExitGameOrRoom = useCallback(() => {
    if (activeRoomCode && profile.uid !== 'local') {
      markRoomPresenceInactive(activeRoomCode, profile.uid);
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setLocalConfig(null);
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

  const showBottomNav = screen === 'tabs';
  const pendingSocialCount =
    friendships.filter((f) => f.status === 'pending' && f.requesterUid !== profile.uid).length +
    incomingInvites.length;

  return (
    <div className="min-h-dvh bg-[#0B0A10] text-white pt-safe pl-safe pr-safe">
      <OfflineIndicator />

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
          onExit={handleExitGameOrRoom}
          onEnterNewOnlineRoom={handleEnterRoom}
          onProfileDeltaApplied={handleProfileDeltaApplied}
        />
      )}

      {/* Floating Bottom Navigation Bar (Jugar / Social / Apariencia / Perfil) */}
      {showBottomNav && (
        <nav
          aria-label="Navegación principal"
          className="fixed left-1/2 -translate-x-1/2 z-40 bottom-nav-safe w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-[#342F4C] bg-[#161421]/95 backdrop-blur-md p-1.5 grid grid-cols-4 gap-1"
        >
          {(
            [
              { id: 'play', label: 'Jugar', icon: Gamepad2 },
              { id: 'social', label: 'Social', icon: Users },
              { id: 'appearance', label: 'Apariencia', icon: Palette },
              { id: 'profile', label: 'Perfil', icon: User },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center rounded-xl py-2 min-h-[48px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1F1C2E] text-white'
                    : 'text-[#9490A8] hover:text-white'
                }`}
              >
                <Icon size={19} className={active ? 'text-[#9D6BFF]' : ''} />
                <span className="mt-1 text-[11px] font-semibold leading-none whitespace-nowrap">
                  {label}
                </span>
                {id === 'social' && pendingSocialCount > 0 && (
                  <span className="absolute top-1.5 right-3 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#06B6D4] px-1 font-mono-num text-[10px] font-bold text-[#0B0A10]">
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
