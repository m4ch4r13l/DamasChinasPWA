import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../firebase';
import { createInitialBoardState } from '../game/board';
import { resolveBoardThemeId } from '../game/boardThemes';
import { resolvePieceStyleId } from '../game/pieceRenderer';
import {
  DEFAULT_ELO,
  MIN_ELO,
  TTL_FINISHED_MS,
  TTL_PLAYING_MS,
  TTL_WAITING_MS,
  generateSafeCode,
  getCornersForPlayerCount,
  pairDocId,
  sanitizeDisplayName,
} from '../game/constants';
import {
  calculatePairwiseElo,
  getModeEloGroup,
  isEligibleForElo,
  type EloPlayerInput,
} from '../game/elo';
import {
  applyValidatedMove,
  countActivePlayers,
  createInitialArcaneState,
  createInitialBlitzState,
  findNextActiveCorner,
  spawnBlitzTimeoutStones,
  type ValidMoveOption,
} from '../game/rules';
import type {
  ArcaneState,
  AvatarId,
  ChatMessage,
  CornerId,
  EloSettlementResult,
  FriendshipDoc,
  GameMode,
  MatchInviteDoc,
  OnlineRoom,
  PlayerDirectoryEntry,
  RoomPlayer,
  UserProfile,
} from '../types/game';

export const LOCAL_PROFILE_STORAGE_KEY = 'damas_arcanas_local_profile_v1';

export function createDefaultLocalProfile(): UserProfile {
  return {
    uid: 'local',
    displayName: 'Jugador',
    avatarId: 'moon',
    uiTheme: 'obsidian_neon',
    boardTheme: 'GALAXY',
    pieceStyle: 'cat_eye',
    cpuDifficulty: 'medium',
    animationsEnabled: true,
    animationSpeed: 'normal',
    soundEnabled: true,
    soundVolumePercent: 80,
    vibrationEnabled: true,
    trophiesCount: 0,
    eloClassic: DEFAULT_ELO,
    gamesClassic: 0,
    eloArcane: DEFAULT_ELO,
    gamesArcane: 0,
  };
}

export function loadLocalProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultLocalProfile();
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...createDefaultLocalProfile(),
      ...parsed,
      boardTheme: resolveBoardThemeId(parsed.boardTheme),
      pieceStyle: resolvePieceStyleId(parsed.pieceStyle),
      displayName: sanitizeDisplayName(parsed.displayName ?? 'Jugador'),
    };
  } catch {
    return createDefaultLocalProfile();
  }
}

export function saveLocalProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(LOCAL_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

function futureTimestamp(offsetMs: number): Timestamp {
  return Timestamp.fromMillis(Date.now() + offsetMs);
}

// ---------- STRUCTURED FIRESTORE ERROR DIAGNOSTICS ----------

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const errObj = error as { code?: string; message?: string } | null;
  const info: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    code: errObj?.code,
    operationType,
    path,
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) ?? [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(info));
  return info;
}

export function formatReadableFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string,
): string {
  const info = logFirestoreError(error, operationType, path);
  const isPerm =
    info.code === 'permission-denied' ||
    info.error.toLowerCase().includes('missing or insufficient permissions');
  if (isPerm) {
    return `Permiso denegado (${operationType} en ${path}). Verifica las reglas de seguridad o App Check de tu base Firestore.`;
  }
  return info.error;
}

// ---------- AUTH ----------

export async function signInWithGoogle(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase aún no está configurado. Pega tus credenciales en src/firebase.ts.');
  }
  const isIOSSafari =
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    /safari/i.test(navigator.userAgent) &&
    !/crios|fxios|edgios/i.test(navigator.userAgent);

  if (isIOSSafari) {
    // In iOS Safari standalone PWA, redirect is much more reliable than popups
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
  }

  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function checkGoogleRedirectResult(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return null;
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch {
    return null;
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeAuthState(cb: (user: User | null) => void): Unsubscribe {
  if (!isFirebaseConfigured || !auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

// ---------- USER PROFILE & PLAYER DIRECTORY ----------

export async function syncUserOnLogin(
  user: User,
  localFallback: UserProfile,
): Promise<{ profile: UserProfile; warning: string | null }> {
  if (!db) throw new Error('Firestore no configurado');

  const userPath = `users/${user.uid}`;
  const dirPath = `player_directory/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const dirRef = doc(db, 'player_directory', user.uid);
  const warnings: string[] = [];

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    throw new Error(formatReadableFirestoreError(err, OperationType.GET, userPath));
  }

  let profile: UserProfile;
  if (userSnap.exists()) {
    const d = userSnap.data() as Partial<UserProfile>;
    profile = {
      ...createDefaultLocalProfile(),
      ...d,
      uid: user.uid,
      displayName: sanitizeDisplayName(d.displayName ?? user.displayName ?? localFallback.displayName),
      avatarId: d.avatarId ?? 'moon',
      boardTheme: resolveBoardThemeId(d.boardTheme),
      pieceStyle: resolvePieceStyleId(d.pieceStyle),
      eloClassic: typeof d.eloClassic === 'number' ? d.eloClassic : DEFAULT_ELO,
      gamesClassic: typeof d.gamesClassic === 'number' ? d.gamesClassic : 0,
      eloArcane: typeof d.eloArcane === 'number' ? d.eloArcane : DEFAULT_ELO,
      gamesArcane: typeof d.gamesArcane === 'number' ? d.gamesArcane : 0,
      trophiesCount: typeof d.trophiesCount === 'number' ? d.trophiesCount : 0,
    };
    try {
      await updateDoc(userRef, { updatedAt: serverTimestamp() });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, userPath);
    }
  } else {
    profile = {
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName ?? localFallback.displayName ?? 'Jugador'),
      avatarId: 'moon',
      uiTheme: localFallback.uiTheme || 'obsidian_neon',
      boardTheme: localFallback.boardTheme || 'GALAXY',
      pieceStyle: localFallback.pieceStyle || 'cat_eye',
      cpuDifficulty: localFallback.cpuDifficulty || 'medium',
      animationsEnabled: localFallback.animationsEnabled ?? true,
      animationSpeed: localFallback.animationSpeed || 'normal',
      soundEnabled: localFallback.soundEnabled ?? true,
      soundVolumePercent: localFallback.soundVolumePercent ?? 80,
      vibrationEnabled: localFallback.vibrationEnabled ?? true,
      trophiesCount: 0,
      eloClassic: DEFAULT_ELO,
      gamesClassic: 0,
      eloArcane: DEFAULT_ELO,
      gamesArcane: 0,
    };
    try {
      await setDoc(userRef, {
        displayName: profile.displayName,
        avatarId: profile.avatarId,
        uiTheme: profile.uiTheme,
        boardTheme: profile.boardTheme,
        pieceStyle: profile.pieceStyle,
        cpuDifficulty: profile.cpuDifficulty,
        animationsEnabled: profile.animationsEnabled,
        animationSpeed: profile.animationSpeed,
        soundEnabled: profile.soundEnabled,
        soundVolumePercent: profile.soundVolumePercent,
        vibrationEnabled: profile.vibrationEnabled,
        trophiesCount: 0,
        eloClassic: DEFAULT_ELO,
        gamesClassic: 0,
        eloArcane: DEFAULT_ELO,
        gamesArcane: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      warnings.push(formatReadableFirestoreError(err, OperationType.CREATE, userPath));
    }
  }

  // Sync player_directory card with 8-char uppercase friendCode
  let existingFriendCode: string | undefined;
  try {
    const dirSnap = await getDoc(dirRef);
    existingFriendCode = dirSnap.exists()
      ? (dirSnap.data() as Partial<PlayerDirectoryEntry>).friendCode
      : undefined;
  } catch (err) {
    warnings.push(formatReadableFirestoreError(err, OperationType.GET, dirPath));
  }

  const friendCode =
    existingFriendCode && existingFriendCode.length === 8
      ? existingFriendCode.toUpperCase()
      : generateSafeCode(8);

  const dirPayload: Omit<PlayerDirectoryEntry, 'updatedAt'> & { updatedAt: unknown } = {
    uid: user.uid,
    displayName: profile.displayName,
    avatarId: profile.avatarId,
    friendCode,
    eloClassic: profile.eloClassic,
    gamesClassic: profile.gamesClassic,
    eloArcane: profile.eloArcane,
    gamesArcane: profile.gamesArcane,
    trophiesCount: profile.trophiesCount,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(dirRef, dirPayload, { merge: true });
    profile.friendCode = friendCode;
  } catch (err) {
    if (existingFriendCode) {
      profile.friendCode = existingFriendCode.toUpperCase();
    }
    logFirestoreError(err, OperationType.WRITE, dirPath);
  }

  saveLocalProfile(profile);
  return { profile, warning: warnings.length > 0 ? warnings[0] : null };
}

export async function updateUserProfileFields(
  uid: string,
  partial: Partial<UserProfile>,
): Promise<void> {
  if (!db || uid === 'local') return;
  const userRef = doc(db, 'users', uid);
  const safePartial: Record<string, unknown> = { ...partial, updatedAt: serverTimestamp() };
  delete safePartial.uid;
  delete safePartial.friendCode;
  if (typeof safePartial.displayName === 'string') {
    safePartial.displayName = sanitizeDisplayName(safePartial.displayName);
  }
  await setDoc(userRef, safePartial, { merge: true });

  // Mirror public fields to player_directory
  const dirUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (safePartial.displayName !== undefined) dirUpdates.displayName = safePartial.displayName;
  if (safePartial.avatarId !== undefined) dirUpdates.avatarId = safePartial.avatarId;
  if (Object.keys(dirUpdates).length > 1) {
    await setDoc(doc(db, 'player_directory', uid), dirUpdates, { merge: true });
  }
}

export function subscribeUserProfile(
  uid: string,
  onUpdate: (profile: Partial<UserProfile>) => void,
): Unsubscribe {
  if (!db || uid === 'local') return () => {};
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as Partial<UserProfile>);
      }
    },
    (err) => {
      logFirestoreError(err, OperationType.GET, path);
    },
  );
}

// ---------- ONLINE ROOMS ----------

function buildPlayerEntry(profile: UserProfile, cornerId: CornerId, gameMode: GameMode): RoomPlayer {
  const modeGroup = getModeEloGroup(gameMode);
  return {
    uid: profile.uid,
    name: sanitizeDisplayName(profile.displayName),
    cornerId,
    avatarId: profile.avatarId,
    elo: modeGroup === 'arcane' ? profile.eloArcane : profile.eloClassic,
    eloGames: modeGroup === 'arcane' ? profile.gamesArcane : profile.gamesClassic,
    resigned: false,
    timedOut: false,
    ready: true,
  };
}

export async function createOnlineRoom(params: {
  hostProfile: UserProfile;
  isPublic: boolean;
  gameMode: GameMode;
  maxPlayers: 2 | 3 | 4 | 5 | 6;
  turnTimer: 0 | 60;
  blitzSeconds: 10 | 20 | 30;
}): Promise<OnlineRoom> {
  if (!db) throw new Error('Firestore no configurado');
  const effectiveUid = auth?.currentUser?.uid ?? params.hostProfile.uid;
  if (!effectiveUid || effectiveUid === 'local') {
    throw new Error('Debes iniciar sesión con Google para crear una sala online.');
  }
  const hostProfile: UserProfile = {
    ...params.hostProfile,
    uid: effectiveUid,
  };

  let roomCode = generateSafeCode(6);
  // Avoid collision
  for (let i = 0; i < 4; i++) {
    try {
      const snap = await getDoc(doc(db, 'online_rooms', roomCode));
      if (!snap.exists()) break;
      roomCode = generateSafeCode(6);
    } catch (err) {
      throw new Error(
        formatReadableFirestoreError(err, OperationType.GET, `online_rooms/${roomCode}`),
      );
    }
  }

  const corners = getCornersForPlayerCount(params.maxPlayers);
  const hostCorner = corners[0];
  const hostPlayer = buildPlayerEntry(hostProfile, hostCorner, params.gameMode);

  const nowMs = Date.now();
  const room: OnlineRoom = {
    roomCode,
    hostUid: effectiveUid,
    status: 'waiting',
    isPublic: params.isPublic,
    gameMode: params.gameMode,
    turnTimer: params.gameMode === 'blitz' ? 0 : params.turnTimer,
    blitzSeconds: params.gameMode === 'blitz' ? params.blitzSeconds : undefined,
    maxPlayers: params.maxPlayers,
    players: [hostPlayer],
    memberUids: [effectiveUid],
    boardState: '', // Exact spec: "" while waiting
    currentCornerId: hostCorner,
    moveCount: 0,
    moveHistory: [],
    lastMove: null,
    winnerUid: null,
    winnerCornerId: null,
    forcedEnd: false,
    arcaneState: null,
    blitzState: null,
    presence: {
      [effectiveUid]: { active: true, seenAt: nowMs },
    },
    rematchRoomCode: null,
  };

  try {
    await setDoc(doc(db, 'online_rooms', roomCode), {
      ...room,
      blitzSeconds: params.gameMode === 'blitz' ? params.blitzSeconds : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      expiresAt: futureTimestamp(TTL_WAITING_MS),
    });
  } catch (err) {
    throw new Error(
      formatReadableFirestoreError(err, OperationType.CREATE, `online_rooms/${roomCode}`),
    );
  }

  return room;
}

export async function joinOnlineRoom(roomCodeRaw: string, profile: UserProfile): Promise<OnlineRoom> {
  if (!db) throw new Error('Firestore no configurado');
  const effectiveUid = auth?.currentUser?.uid ?? profile.uid;
  if (!effectiveUid || effectiveUid === 'local') {
    throw new Error('Debes iniciar sesión con Google para unirte a una sala online.');
  }
  const safeProfile: UserProfile = { ...profile, uid: effectiveUid };
  const roomCode = roomCodeRaw.trim().toUpperCase();
  const roomRef = doc(db, 'online_rooms', roomCode);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('No se encontró ninguna sala con ese código.');
      }
      const room = snap.data() as OnlineRoom;
      const alreadyIn = room.memberUids.includes(effectiveUid);

      if (alreadyIn) {
        tx.update(roomRef, {
          [`presence.${effectiveUid}`]: { active: true, seenAt: Date.now() },
          updatedAt: serverTimestamp(),
        });
        return room;
      }

      if (room.status !== 'waiting') {
        throw new Error('Esta sala ya comenzó o finalizó.');
      }
      if (room.players.length >= room.maxPlayers) {
        throw new Error('La sala está llena.');
      }

      const corners = getCornersForPlayerCount(room.maxPlayers);
      const used = new Set(room.players.map((p) => p.cornerId));
      const freeCorner = corners.find((c) => !used.has(c));
      if (freeCorner === undefined) {
        throw new Error('No hay esquinas disponibles.');
      }

      const nextPlayer = buildPlayerEntry(safeProfile, freeCorner, room.gameMode);
      const nextPlayers = [...room.players, nextPlayer];
      const nextMembers = [...room.memberUids, effectiveUid];

      tx.update(roomRef, {
        players: nextPlayers,
        memberUids: nextMembers,
        [`presence.${effectiveUid}`]: { active: true, seenAt: Date.now() },
        updatedAt: serverTimestamp(),
      });

      return {
        ...room,
        players: nextPlayers,
        memberUids: nextMembers,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('No se encontró') ||
        err.message.includes('ya comenzó') ||
        err.message.includes('está llena') ||
        err.message.includes('No hay esquinas'))
    ) {
      throw err;
    }
    throw new Error(
      formatReadableFirestoreError(err, OperationType.WRITE, `online_rooms/${roomCode}`),
    );
  }
}

export async function addBotToRoom(roomCode: string): Promise<void> {
  if (!db) throw new Error('Firestore no configurado');
  const roomRef = doc(db, 'online_rooms', roomCode);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as OnlineRoom;
    if (room.status !== 'waiting' || room.players.length >= room.maxPlayers) return;

    const corners = getCornersForPlayerCount(room.maxPlayers);
    const usedCorners = new Set(room.players.map((p) => p.cornerId));
    const freeCorner = corners.find((c) => !usedCorners.has(c));
    if (freeCorner === undefined) return;

    const usedBotNums = new Set(
      room.players.filter((p) => p.uid.startsWith('cpu_')).map((p) => p.uid),
    );
    let botUid = 'cpu_1';
    for (let i = 1; i <= 5; i++) {
      if (!usedBotNums.has(`cpu_${i}`)) {
        botUid = `cpu_${i}`;
        break;
      }
    }

    // Exact spec: bots use uid cpu_1..cpu_5 and omit avatarId/elo/eloGames
    const botPlayer: RoomPlayer = {
      uid: botUid,
      name: `CPU ${botUid.split('_')[1]}`,
      cornerId: freeCorner,
      isBot: true,
      resigned: false,
      timedOut: false,
      ready: true,
    };

    tx.update(roomRef, {
      players: [...room.players, botPlayer],
      updatedAt: serverTimestamp(),
    });
  });
}

export async function removeBotFromRoom(roomCode: string, botUid: string): Promise<void> {
  if (!db) throw new Error('Firestore no configurado');
  const roomRef = doc(db, 'online_rooms', roomCode);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as OnlineRoom;
    if (room.status !== 'waiting') return;
    tx.update(roomRef, {
      players: room.players.filter((p) => p.uid !== botUid),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function startOnlineRoom(roomCode: string): Promise<void> {
  if (!db) throw new Error('Firestore no configurado');
  const roomRef = doc(db, 'online_rooms', roomCode);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as OnlineRoom;
    if (room.status !== 'waiting') return;
    if (room.players.length < 2) {
      throw new Error('Se necesitan al menos 2 jugadores para iniciar.');
    }

    const activeCorners = [...room.players]
      .sort((a, b) => a.cornerId - b.cornerId)
      .map((p) => p.cornerId);

    const boardState = createInitialBoardState(activeCorners);
    const arcaneState =
      room.gameMode === 'arcane' ? createInitialArcaneState(activeCorners, boardState) : null;
    const blitzState =
      room.gameMode === 'blitz'
        ? createInitialBlitzState(activeCorners, room.blitzSeconds ?? 20)
        : null;

    tx.update(roomRef, {
      status: 'playing',
      boardState,
      currentCornerId: activeCorners[0],
      moveCount: 0,
      moveHistory: [],
      lastMove: null,
      winnerUid: null,
      winnerCornerId: null,
      forcedEnd: false,
      arcaneState,
      blitzState,
      updatedAt: serverTimestamp(),
      expiresAt: futureTimestamp(TTL_PLAYING_MS),
    });
  });
}

export async function submitOnlineMove(params: {
  roomCode: string;
  actorUid: string;
  fromKey: string;
  move: ValidMoveOption;
  expectedMoveCount: number;
  elapsedMs?: number;
}): Promise<void> {
  if (!db) return;
  const roomRef = doc(db, 'online_rooms', params.roomCode);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as OnlineRoom;
    if (room.status !== 'playing') return;
    if (room.moveCount !== params.expectedMoveCount) return;

    const currentPlayer = room.players.find((p) => p.cornerId === room.currentCornerId);
    if (!currentPlayer) return;

    // Humans can only move themselves; any human in memberUids can submit a bot's turn
    const isBotTurn = Boolean(currentPlayer.isBot || currentPlayer.uid.startsWith('cpu_'));
    if (isBotTurn) {
      if (!room.memberUids.includes(params.actorUid)) return;
    } else if (currentPlayer.uid !== params.actorUid) {
      return;
    }

    const applied = applyValidatedMove({
      boardState: room.boardState,
      players: room.players,
      gameMode: room.gameMode,
      currentCornerId: room.currentCornerId,
      moveCount: room.moveCount,
      fromKey: params.fromKey,
      move: params.move,
      arcaneState: room.arcaneState,
      blitzState: room.blitzState,
      elapsedMs: params.elapsedMs ?? 0,
    });

    const updates: Record<string, unknown> = {
      boardState: applied.boardState,
      currentCornerId: applied.currentCornerId,
      moveCount: applied.moveCount,
      moveHistory: [...(room.moveHistory ?? []), applied.moveRecord],
      lastMove: applied.lastMove,
      arcaneState: applied.arcaneState,
      blitzState: applied.blitzState,
      status: applied.status,
      winnerCornerId: applied.winnerCornerId,
      winnerUid: applied.winnerUid,
      updatedAt: serverTimestamp(),
    };

    if (applied.status === 'finished') {
      updates.expiresAt = futureTimestamp(TTL_FINISHED_MS);
    }

    tx.update(roomRef, updates);
  });
}

export async function updateOnlineArcaneState(
  roomCode: string,
  arcaneState: ArcaneState,
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'online_rooms', roomCode), {
    arcaneState,
    updatedAt: serverTimestamp(),
  });
}

export async function resignOnlineRoom(roomCode: string, uid: string): Promise<void> {
  if (!db) return;
  const roomRef = doc(db, 'online_rooms', roomCode);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as OnlineRoom;

    if (room.status === 'waiting') {
      const nextPlayers = room.players.filter((p) => p.uid !== uid);
      const nextMembers = room.memberUids.filter((id) => id !== uid);
      if (nextMembers.length === 0) {
        tx.delete(roomRef);
      } else {
        tx.update(roomRef, {
          players: nextPlayers,
          memberUids: nextMembers,
          hostUid: room.hostUid === uid ? nextMembers[0] : room.hostUid,
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (room.status !== 'playing') return;

    const nextPlayers = room.players.map((p) =>
      p.uid === uid ? { ...p, resigned: true } : p,
    );
    const remaining = countActivePlayers(nextPlayers);

    if (remaining.length <= 1) {
      const winner = remaining[0] ?? null;
      tx.update(roomRef, {
        players: nextPlayers,
        status: 'finished',
        winnerUid: winner?.uid ?? null,
        winnerCornerId: winner?.cornerId ?? null,
        forcedEnd: remaining.length === 0,
        expiresAt: futureTimestamp(TTL_FINISHED_MS),
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextCorner =
        room.players.find((p) => p.uid === uid)?.cornerId === room.currentCornerId
          ? findNextActiveCorner(nextPlayers, room.currentCornerId)
          : room.currentCornerId;
      tx.update(roomRef, {
        players: nextPlayers,
        currentCornerId: nextCorner,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function timeoutPlayerInBlitzRoom(
  roomCode: string,
  timedOutCornerId: CornerId,
  expectedMoveCount: number,
): Promise<void> {
  if (!db) return;
  const roomRef = doc(db, 'online_rooms', roomCode);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = snap.data() as OnlineRoom;
    if (room.status !== 'playing' || room.gameMode !== 'blitz') return;
    if (room.moveCount !== expectedMoveCount) return;
    if (room.currentCornerId !== timedOutCornerId) return;

    const nextPlayers = room.players.map((p) =>
      p.cornerId === timedOutCornerId ? { ...p, timedOut: true } : p,
    );
    const remaining = countActivePlayers(nextPlayers);

    let nextBlitz = room.blitzState
      ? {
          ...room.blitzState,
          clocksMs: { ...room.blitzState.clocksMs, [String(timedOutCornerId)]: 0 },
          turnStartedAtMs: Date.now(),
        }
      : null;

    if (room.players.length >= 3 && nextBlitz) {
      nextBlitz = spawnBlitzTimeoutStones(room.boardState, nextBlitz, 3);
    }

    if (remaining.length <= 1) {
      const winner = remaining[0] ?? null;
      tx.update(roomRef, {
        players: nextPlayers,
        blitzState: nextBlitz,
        status: 'finished',
        winnerUid: winner?.uid ?? null,
        winnerCornerId: winner?.cornerId ?? null,
        expiresAt: futureTimestamp(TTL_FINISHED_MS),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.update(roomRef, {
        players: nextPlayers,
        blitzState: nextBlitz,
        currentCornerId: findNextActiveCorner(nextPlayers, timedOutCornerId),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function heartbeatRoomPresence(roomCode: string, uid: string): Promise<void> {
  if (!db || !roomCode || uid === 'local') return;
  try {
    await updateDoc(doc(db, 'online_rooms', roomCode), {
      [`presence.${uid}`]: { active: true, seenAt: Date.now() },
    });
  } catch {
    // ignore transient offline errors
  }
}

export async function markRoomPresenceInactive(roomCode: string, uid: string): Promise<void> {
  if (!db || !roomCode || uid === 'local') return;
  try {
    await updateDoc(doc(db, 'online_rooms', roomCode), {
      [`presence.${uid}`]: { active: false, seenAt: Date.now() },
    });
  } catch {
    // ignore
  }
}

export function subscribePublicRooms(
  onUpdate: (rooms: OnlineRoom[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'online_rooms'),
    where('isPublic', '==', true),
    where('status', '==', 'waiting'),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs.map((d) => d.data() as OnlineRoom);
      rooms.sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onUpdate(rooms);
    },
    (err) => {
      const message = formatReadableFirestoreError(err, OperationType.LIST, 'online_rooms');
      onError?.(new Error(message));
    },
  );
}

export function subscribeRoom(
  roomCode: string,
  onUpdate: (room: OnlineRoom | null) => void,
): Unsubscribe {
  if (!db) return () => {};
  const path = `online_rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'online_rooms', roomCode),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as OnlineRoom) : null);
    },
    (err) => {
      logFirestoreError(err, OperationType.GET, path);
    },
  );
}

// ---------- ATOMIC IDEMPOTENT ELO SETTLEMENT ----------

export async function settleRoomEloForUser(
  room: OnlineRoom,
  uid: string,
): Promise<EloSettlementResult | null> {
  if (!db || uid === 'local') return null;
  if (!isEligibleForElo(room)) return null;

  const humans = room.players.filter((p) => !p.isBot && !p.uid.startsWith('cpu_'));
  if (!humans.some((h) => h.uid === uid)) return null;

  const modeGroup = getModeEloGroup(room.gameMode);
  const receiptRef = doc(db, 'users', uid, 'elo_settlements', room.roomCode);
  const userRef = doc(db, 'users', uid);
  const dirRef = doc(db, 'player_directory', uid);

  return runTransaction(db, async (tx) => {
    const existingReceipt = await tx.get(receiptRef);
    if (existingReceipt.exists()) {
      return existingReceipt.data() as EloSettlementResult;
    }

    const userSnap = await tx.get(userRef);
    if (!userSnap.exists()) return null;
    const u = userSnap.data() as Partial<UserProfile>;

    const beforeElo =
      modeGroup === 'arcane'
        ? (typeof u.eloArcane === 'number' ? u.eloArcane : DEFAULT_ELO)
        : (typeof u.eloClassic === 'number' ? u.eloClassic : DEFAULT_ELO);
    const beforeGames =
      modeGroup === 'arcane'
        ? (typeof u.gamesArcane === 'number' ? u.gamesArcane : 0)
        : (typeof u.gamesClassic === 'number' ? u.gamesClassic : 0);

    const inputs: EloPlayerInput[] = humans.map((p) => ({
      uid: p.uid,
      elo: p.uid === uid ? beforeElo : (typeof p.elo === 'number' ? p.elo : DEFAULT_ELO),
      games: p.uid === uid ? beforeGames : (typeof p.eloGames === 'number' ? p.eloGames : 0),
      isWinner: p.uid === room.winnerUid,
      resignedOrTimedOut: Boolean(p.resigned || p.timedOut),
    }));

    const outcomes = calculatePairwiseElo(inputs, room.moveCount, room.players.length);
    const mine = outcomes.find((o) => o.uid === uid);
    if (!mine) return null;

    const afterElo = Math.max(MIN_ELO, mine.afterElo);
    const afterGames = beforeGames + 1;
    const isWinner = mine.isWinner;

    const receipt: EloSettlementResult = {
      uid,
      modeGroup,
      beforeElo,
      afterElo,
      delta: afterElo - beforeElo,
      beforeGames,
      afterGames,
      protectedByEarlyAbandon: mine.protectedByEarlyAbandon,
      isWinner,
      roomCode: room.roomCode,
    };

    tx.set(receiptRef, {
      ...receipt,
      settledAt: serverTimestamp(),
    });

    const eloField = modeGroup === 'arcane' ? 'eloArcane' : 'eloClassic';
    const gamesField = modeGroup === 'arcane' ? 'gamesArcane' : 'gamesClassic';
    const nextTrophies =
      (typeof u.trophiesCount === 'number' ? u.trophiesCount : 0) + (isWinner ? 1 : 0);

    tx.update(userRef, {
      [eloField]: afterElo,
      [gamesField]: afterGames,
      trophiesCount: nextTrophies,
      updatedAt: serverTimestamp(),
    });

    tx.set(
      dirRef,
      {
        [eloField]: afterElo,
        [gamesField]: afterGames,
        trophiesCount: nextTrophies,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    return receipt;
  });
}

// ---------- ROOM CHAT ----------

export function subscribeRoomMessages(
  roomCode: string,
  onUpdate: (messages: ChatMessage[]) => void,
): Unsubscribe {
  if (!db) return () => {};
  const q = query(
    collection(db, 'online_rooms', roomCode, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  const path = `online_rooms/${roomCode}/messages`;
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        })),
      );
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function sendRoomMessage(params: {
  roomCode: string;
  senderUid: string;
  senderName: string;
  senderCornerId: CornerId;
  senderAvatarId?: AvatarId;
  text: string;
}): Promise<void> {
  if (!db) return;
  const trimmed = params.text.trim().slice(0, 240);
  if (!trimmed) return;
  await addDoc(collection(db, 'online_rooms', params.roomCode, 'messages'), {
    roomCode: params.roomCode,
    senderUid: params.senderUid,
    senderName: sanitizeDisplayName(params.senderName),
    senderCornerId: params.senderCornerId,
    senderAvatarId: params.senderAvatarId ?? 'moon',
    text: trimmed,
    createdAt: serverTimestamp(),
  });
}

// ---------- SOCIAL: DIRECTORY, FRIENDSHIPS, INVITES, DIRECT CHATS ----------

export async function findPlayerByFriendCode(codeRaw: string): Promise<PlayerDirectoryEntry | null> {
  if (!db) throw new Error('Firestore no configurado');
  const code = codeRaw.trim().toUpperCase();
  if (code.length < 4) return null;
  const q = query(
    collection(db, 'player_directory'),
    where('friendCode', '==', code),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data() as PlayerDirectoryEntry;
}

export function subscribeFriendships(
  uid: string,
  onUpdate: (items: FriendshipDoc[]) => void,
): Unsubscribe {
  if (!db || uid === 'local') {
    onUpdate([]);
    return () => {};
  }
  const q = query(collection(db, 'friendships'), where('uids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FriendshipDoc, 'id'>),
        })),
      );
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, 'friendships');
    },
  );
}

export async function sendFriendRequest(
  me: UserProfile,
  target: PlayerDirectoryEntry,
): Promise<void> {
  if (!db) throw new Error('Firestore no configurado');
  if (me.uid === target.uid) throw new Error('No puedes agregarte a ti mismo.');
  const id = pairDocId(me.uid, target.uid);
  const uids: [string, string] = me.uid < target.uid ? [me.uid, target.uid] : [target.uid, me.uid];
  await setDoc(doc(db, 'friendships', id), {
    uids,
    requesterUid: me.uid,
    status: 'pending',
    profiles: {
      [me.uid]: {
        displayName: me.displayName,
        avatarId: me.avatarId,
        friendCode: me.friendCode ?? '',
      },
      [target.uid]: {
        displayName: target.displayName,
        avatarId: target.avatarId,
        friendCode: target.friendCode,
      },
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'friendships', friendshipId), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'friendships', friendshipId));
}

export function subscribeIncomingInvites(
  uid: string,
  onUpdate: (invites: MatchInviteDoc[]) => void,
): Unsubscribe {
  if (!db || uid === 'local') {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'match_invites'),
    where('toUid', '==', uid),
    where('status', '==', 'pending'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MatchInviteDoc, 'id'>),
        })),
      );
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, 'match_invites');
    },
  );
}

export async function sendMatchInvite(params: {
  roomCode: string;
  gameMode: GameMode;
  from: UserProfile;
  toUid: string;
}): Promise<void> {
  if (!db) return;
  await addDoc(collection(db, 'match_invites'), {
    roomCode: params.roomCode,
    gameMode: params.gameMode,
    fromUid: params.from.uid,
    fromName: params.from.displayName,
    fromAvatarId: params.from.avatarId,
    toUid: params.toUid,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
}

export async function respondMatchInvite(
  inviteId: string,
  status: 'accepted' | 'declined',
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, 'match_invites', inviteId), { status });
}

export function subscribeDirectMessages(
  uidA: string,
  uidB: string,
  onUpdate: (messages: ChatMessage[]) => void,
): Unsubscribe {
  if (!db) return () => {};
  const id = pairDocId(uidA, uidB);
  const q = query(
    collection(db, 'direct_chats', id, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  const path = `direct_chats/${id}/messages`;
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        })),
      );
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function sendDirectMessage(params: {
  sender: UserProfile;
  peerUid: string;
  text: string;
}): Promise<void> {
  if (!db) return;
  const trimmed = params.text.trim().slice(0, 240);
  if (!trimmed) return;
  const id = pairDocId(params.sender.uid, params.peerUid);
  const participants =
    params.sender.uid < params.peerUid
      ? [params.sender.uid, params.peerUid]
      : [params.peerUid, params.sender.uid];

  await setDoc(
    doc(db, 'direct_chats', id),
    {
      participants,
      lastMessage: trimmed,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await addDoc(collection(db, 'direct_chats', id, 'messages'), {
    senderUid: params.sender.uid,
    senderName: params.sender.displayName,
    senderAvatarId: params.sender.avatarId,
    text: trimmed,
    createdAt: serverTimestamp(),
  });
}
