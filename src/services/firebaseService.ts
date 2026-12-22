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
import { SORTED_HOLES, createInitialBoardState } from '../game/board';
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

const ALLOWED_UI_THEMES = new Set([
  'classic_gold',
  'royal_navy',
  'forest_emerald',
  'velvet_rose',
  'obsidian_neon',
  'light_minimal',
]);

function sanitizeUiTheme(theme: unknown): UserProfile['uiTheme'] {
  return typeof theme === 'string' && ALLOWED_UI_THEMES.has(theme)
    ? (theme as UserProfile['uiTheme'])
    : 'obsidian_neon';
}

export function loadLocalProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultLocalProfile();
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...createDefaultLocalProfile(),
      ...parsed,
      uiTheme: sanitizeUiTheme(parsed.uiTheme),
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
      uiTheme: sanitizeUiTheme(d.uiTheme),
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
      uiTheme: sanitizeUiTheme(localFallback.uiTheme),
      boardTheme: resolveBoardThemeId(localFallback.boardTheme),
      pieceStyle: resolvePieceStyleId(localFallback.pieceStyle),
      cpuDifficulty: localFallback.cpuDifficulty || 'medium',
      animationsEnabled: localFallback.animationsEnabled ?? true,
      animationSpeed: localFallback.animationSpeed || 'normal',
      soundEnabled: localFallback.soundEnabled ?? true,
      soundVolumePercent: Math.round(Math.min(100, Math.max(0, localFallback.soundVolumePercent ?? 80))),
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

  // Sync player_directory card (exact Android fields: uid, friendCode, displayName, avatarId, trophiesCount, updatedAt)
  let dirExists = false;
  let existingDir: Partial<PlayerDirectoryEntry> | undefined;
  try {
    const dirSnap = await getDoc(dirRef);
    if (dirSnap.exists()) {
      dirExists = true;
      existingDir = dirSnap.data() as Partial<PlayerDirectoryEntry>;
    }
  } catch (err) {
    warnings.push(formatReadableFirestoreError(err, OperationType.GET, dirPath));
  }

  const existingFriendCode = existingDir?.friendCode;
  const friendCode =
    existingFriendCode && existingFriendCode.length === 8
      ? existingFriendCode.toUpperCase()
      : generateSafeCode(8);

  if (existingFriendCode) {
    profile.friendCode = existingFriendCode.toUpperCase();
  }

  if (dirExists) {
    const dirDiff: Record<string, unknown> = {};
    if (existingDir?.displayName !== profile.displayName) {
      dirDiff.displayName = profile.displayName;
    }
    if (existingDir?.avatarId !== profile.avatarId) {
      dirDiff.avatarId = profile.avatarId;
    }
    if (existingDir?.trophiesCount !== profile.trophiesCount) {
      dirDiff.trophiesCount = Math.round(profile.trophiesCount);
    }
    if (Object.keys(dirDiff).length > 0) {
      dirDiff.updatedAt = serverTimestamp();
      try {
        await updateDoc(dirRef, dirDiff);
      } catch (err) {
        logFirestoreError(err, OperationType.UPDATE, dirPath);
      }
    }
  } else {
    const dirPayload = {
      uid: user.uid,
      friendCode,
      displayName: profile.displayName,
      avatarId: profile.avatarId,
      trophiesCount: Math.round(Math.max(0, profile.trophiesCount)),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(dirRef, dirPayload);
      profile.friendCode = friendCode;
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, dirPath);
    }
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
  if (safePartial.uiTheme !== undefined) {
    safePartial.uiTheme = sanitizeUiTheme(safePartial.uiTheme);
  }
  await updateDoc(userRef, safePartial);

  // Mirror exact public fields allowed by Android player_directory rules
  const dirUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (safePartial.displayName !== undefined) dirUpdates.displayName = safePartial.displayName;
  if (safePartial.avatarId !== undefined) dirUpdates.avatarId = safePartial.avatarId;
  if (safePartial.trophiesCount !== undefined) {
    dirUpdates.trophiesCount = Math.round(Number(safePartial.trophiesCount) || 0);
  }
  if (Object.keys(dirUpdates).length > 1) {
    try {
      await updateDoc(doc(db, 'player_directory', uid), dirUpdates);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `player_directory/${uid}`);
    }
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

function normalizeRoomDoc(raw: Record<string, unknown>): OnlineRoom {
  const players = (Array.isArray(raw.players) ? raw.players : []) as RoomPlayer[];
  const turnIdx =
    typeof raw.currentTurnIndex === 'number' && raw.currentTurnIndex >= 0
      ? raw.currentTurnIndex
      : 0;
  const activePlayer = players[turnIdx] ?? players[0];
  const activeCorners = Array.isArray(raw.activeCorners)
    ? (raw.activeCorners as CornerId[])
    : players.map((p) => p.cornerId);
  const derivedCornerId: CornerId =
    typeof activePlayer?.cornerId === 'number'
      ? activePlayer.cornerId
      : typeof raw.currentCornerId === 'number'
        ? (raw.currentCornerId as CornerId)
        : (activeCorners[turnIdx] ?? 0);

  // Normalize blitzState between Android (`clocks`, `initSec`) and web UI (`clocksMs`, `perPlayerSeconds`)
  let blitzState: OnlineRoom['blitzState'] = null;
  if (raw.blitzState && typeof raw.blitzState === 'object') {
    const b = raw.blitzState as Record<string, unknown>;
    const initSec =
      b.initSec === 10 || b.initSec === 20 || b.initSec === 30
        ? b.initSec
        : b.perPlayerSeconds === 10 || b.perPlayerSeconds === 20 || b.perPlayerSeconds === 30
          ? b.perPlayerSeconds
          : 20;
    const rawClocks = (b.clocks ?? b.clocksMs ?? {}) as Record<string, number>;
    const turnStartedAtRaw = raw.turnStartedAt as { toMillis?: () => number } | undefined;
    const turnStartedAtMs =
      typeof b.turnStartedAtMs === 'number'
        ? b.turnStartedAtMs
        : turnStartedAtRaw?.toMillis?.() ?? Date.now();
    blitzState = {
      perPlayerSeconds: initSec,
      clocksMs: rawClocks,
      stones: Array.isArray(b.stones) ? (b.stones as string[]) : [],
      turnStartedAtMs,
    };
  }

  // Normalize arcaneState between Android (`shoveJump: bool`, `decoy: map`) and web UI
  let arcaneState: OnlineRoom['arcaneState'] = null;
  if (raw.arcaneState && typeof raw.arcaneState === 'object') {
    const a = raw.arcaneState as Record<string, unknown>;
    const decoyObj = a.decoy as { c?: string } | string | null | undefined;
    arcaneState = {
      runes: Array.isArray(a.runes) ? (a.runes as ArcaneState['runes']) : [],
      inventories: (a.inventories ?? {}) as ArcaneState['inventories'],
      frozen: (a.frozen ?? {}) as ArcaneState['frozen'],
      walls: (a.walls ?? {}) as ArcaneState['walls'],
      shields: (a.shields ?? {}) as ArcaneState['shields'],
      skipped: Array.isArray(a.skipped) ? (a.skipped as number[]) : [],
      phantom: Array.isArray(a.phantom) ? (a.phantom as number[]) : [],
      doubleStep: Array.isArray(a.doubleStep) ? (a.doubleStep as number[]) : [],
      doubleFirst: typeof a.doubleFirst === 'number' ? a.doubleFirst : null,
      shoveJump: Array.isArray(a.shoveJump)
        ? (a.shoveJump as number[])
        : a.shoveJump
          ? [derivedCornerId]
          : [],
      spawnTurns: typeof a.spawnTurns === 'number' ? a.spawnTurns : 0,
      seq: typeof a.seq === 'number' ? a.seq : 0,
      decoy: typeof decoyObj === 'string' ? decoyObj : decoyObj?.c ?? null,
      lastEvent: (a.lastEvent ?? null) as ArcaneState['lastEvent'],
    };
  }

  // Normalize lastMove so Android moves (which may only store moveHistory indices) animate cleanly
  let lastMove: OnlineRoom['lastMove'] = null;
  const rawLastMove = raw.lastMove as Record<string, unknown> | null | undefined;
  const toCoordKey = (entry: unknown): string | null => {
    if (typeof entry === 'string' && entry.includes(',')) return entry;
    if (typeof entry === 'number' && Number.isInteger(entry) && SORTED_HOLES[entry]) {
      return SORTED_HOLES[entry].key;
    }
    return null;
  };
  if (rawLastMove && Array.isArray(rawLastMove.path) && rawLastMove.path.length >= 2) {
    const normalizedPath = rawLastMove.path
      .map(toCoordKey)
      .filter((k): k is string => k !== null);
    if (normalizedPath.length >= 2) {
      const fromHole = SORTED_HOLES.find((h) => h.key === normalizedPath[0]);
      const toHole = SORTED_HOLES.find((h) => h.key === normalizedPath[normalizedPath.length - 1]);
      if (fromHole && toHole) {
        lastMove = {
          fromQ: typeof rawLastMove.fromQ === 'number' ? rawLastMove.fromQ : fromHole.q,
          fromR: typeof rawLastMove.fromR === 'number' ? rawLastMove.fromR : fromHole.r,
          toQ: typeof rawLastMove.toQ === 'number' ? rawLastMove.toQ : toHole.q,
          toR: typeof rawLastMove.toR === 'number' ? rawLastMove.toR : toHole.r,
          playerSlot: (typeof rawLastMove.playerSlot === 'number'
            ? rawLastMove.playerSlot
            : derivedCornerId) as CornerId,
          path: normalizedPath,
        };
      }
    }
  }
  if (!lastMove && Array.isArray(raw.moveHistory) && raw.moveHistory.length > 0) {
    const lastRec = raw.moveHistory[raw.moveHistory.length - 1] as Record<string, unknown> | null;
    if (lastRec && Array.isArray(lastRec.path) && lastRec.path.length >= 2) {
      const normalizedPath = lastRec.path
        .map(toCoordKey)
        .filter((k): k is string => k !== null);
      if (normalizedPath.length >= 2) {
        const fromHole = SORTED_HOLES.find((h) => h.key === normalizedPath[0]);
        const toHole = SORTED_HOLES.find((h) => h.key === normalizedPath[normalizedPath.length - 1]);
        if (fromHole && toHole) {
          lastMove = {
            fromQ: fromHole.q,
            fromR: fromHole.r,
            toQ: toHole.q,
            toR: toHole.r,
            playerSlot: (typeof lastRec.p === 'number' ? lastRec.p : derivedCornerId) as CornerId,
            path: normalizedPath,
          };
        }
      }
    }
  }

  return {
    ...(raw as unknown as OnlineRoom),
    players,
    activeCorners,
    currentTurnIndex: turnIdx,
    currentTurnUid:
      typeof raw.currentTurnUid === 'string'
        ? raw.currentTurnUid
        : (activePlayer?.uid ?? ''),
    currentCornerId: derivedCornerId,
    lastMove,
    winnerCornerId:
      typeof raw.winnerCornerId === 'number'
        ? (raw.winnerCornerId as CornerId)
        : typeof raw.winnerUid === 'string'
          ? (players.find((p) => p.uid === raw.winnerUid)?.cornerId ?? null)
          : null,
    arcaneState,
    blitzState,
  };
}

function serializeArcaneStateForFirestore(a: ArcaneState): Record<string, unknown> {
  const out: Record<string, unknown> = {
    runes: a.runes.slice(0, 5),
    inventories: a.inventories,
    frozen: a.frozen,
    walls: a.walls,
    shields: a.shields,
    skipped: a.skipped,
    phantom: a.phantom,
    doubleStep: a.doubleStep,
    doubleFirst: a.doubleFirst,
    shoveJump: a.shoveJump.length > 0,
    spawnTurns: a.spawnTurns,
    seq: Math.max(0, Math.round(a.seq)),
  };
  if (a.lastEvent) {
    out.lastEvent = a.lastEvent;
  }
  return out;
}

function serializeBlitzStateForFirestore(b: NonNullable<OnlineRoom['blitzState']>): Record<string, unknown> {
  return {
    clocks: b.clocksMs,
    stones: b.stones.slice(0, 61),
    initSec: b.perPlayerSeconds,
  };
}

function buildPlayerEntry(profile: UserProfile, cornerId: CornerId, gameMode: GameMode): RoomPlayer {
  const modeGroup = getModeEloGroup(gameMode);
  return {
    uid: profile.uid,
    name: sanitizeDisplayName(profile.displayName),
    cornerId,
    avatarId: profile.avatarId,
    elo: Math.round(modeGroup === 'arcane' ? profile.eloArcane : profile.eloClassic),
    eloGames: Math.round(modeGroup === 'arcane' ? profile.gamesArcane : profile.gamesClassic),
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
  activeCorners?: CornerId[];
  hostCornerId?: CornerId;
  cpuCount?: number;
  cpuDifficulty?: UserProfile['cpuDifficulty'];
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

  const roomCode = generateSafeCode(6);
  const corners =
    params.activeCorners && params.activeCorners.length === params.maxPlayers
      ? [...params.activeCorners]
      : getCornersForPlayerCount(params.maxPlayers);
  const hostCorner =
    params.hostCornerId !== undefined && corners.includes(params.hostCornerId)
      ? params.hostCornerId
      : corners[0];
  const hostPlayer = buildPlayerEntry(hostProfile, hostCorner, params.gameMode);

  // Optionally seat CPU players into remaining active corners right on creation
  const requestedCpus = Math.max(0, Math.min(params.maxPlayers - 1, Math.floor(params.cpuCount ?? 0)));
  const remainingCorners = corners.filter((c) => c !== hostCorner);
  const initialPlayers: RoomPlayer[] = [hostPlayer];
  for (let i = 0; i < requestedCpus && i < remainingCorners.length; i++) {
    const botNum = i + 1;
    initialPlayers.push({
      uid: `cpu_${botNum}`,
      name: `CPU ${botNum}`,
      cornerId: remainingCorners[i],
      isBot: true,
      resigned: false,
      timedOut: false,
      ready: true,
    });
  }

  const cpuDiff = params.cpuDifficulty ?? hostProfile.cpuDifficulty ?? 'medium';

  // Exact keys allowed by Android isValidCreateRoom rule
  const createPayload: Record<string, unknown> = {
    roomCode,
    hostUid: effectiveUid,
    status: 'waiting',
    isPublic: params.isPublic,
    maxPlayers: params.maxPlayers,
    memberUids: [effectiveUid],
    players: initialPlayers,
    cpuDifficulty: cpuDiff,
    activeCorners: corners,
    gameMode: params.gameMode,
    turnTimer: params.gameMode === 'blitz' ? 0 : params.turnTimer,
    boardState: '',
    currentTurnIndex: 0,
    currentTurnUid: effectiveUid,
    moveCount: 0,
    presence: {
      [effectiveUid]: { active: true, seenAt: serverTimestamp() },
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt: futureTimestamp(TTL_WAITING_MS),
  };
  if (params.gameMode === 'blitz') {
    createPayload.blitzSeconds = params.blitzSeconds;
  }

  try {
    await setDoc(doc(db, 'online_rooms', roomCode), createPayload);
  } catch (err) {
    throw new Error(
      formatReadableFirestoreError(err, OperationType.CREATE, `online_rooms/${roomCode}`),
    );
  }

  return {
    roomCode,
    hostUid: effectiveUid,
    status: 'waiting',
    isPublic: params.isPublic,
    gameMode: params.gameMode,
    turnTimer: params.gameMode === 'blitz' ? 0 : params.turnTimer,
    blitzSeconds: params.gameMode === 'blitz' ? params.blitzSeconds : undefined,
    cpuDifficulty: cpuDiff,
    activeCorners: corners,
    maxPlayers: params.maxPlayers,
    players: initialPlayers,
    memberUids: [effectiveUid],
    boardState: '',
    currentTurnIndex: 0,
    currentTurnUid: effectiveUid,
    currentCornerId: hostCorner,
    moveCount: 0,
    arcaneState: null,
    blitzState: null,
    presence: {
      [effectiveUid]: { active: true, seenAt: Date.now() },
    },
  };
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
      const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
      const alreadyIn = room.memberUids.includes(effectiveUid);

      if (alreadyIn) {
        // Presence update uses its own rule (`next.updatedAt == prev.updatedAt`)
        tx.update(roomRef, {
          [`presence.${effectiveUid}`]: { active: true, seenAt: serverTimestamp() },
        });
        return room;
      }

      if (room.status !== 'waiting') {
        throw new Error('Esta sala ya comenzó o finalizó.');
      }
      if (room.players.length >= room.maxPlayers) {
        throw new Error('La sala está llena.');
      }

      const corners = room.activeCorners ?? getCornersForPlayerCount(room.maxPlayers);
      const used = new Set(room.players.map((p) => p.cornerId));
      const freeCorner = corners.find((c) => !used.has(c));
      if (freeCorner === undefined) {
        throw new Error('No hay esquinas disponibles.');
      }

      const nextPlayer = buildPlayerEntry(safeProfile, freeCorner, room.gameMode);
      const nextPlayers = [...room.players, nextPlayer];
      const nextMembers = [...room.memberUids, effectiveUid];

      // Exact keys allowed by Android canUpdateWaitingRoom (Join)
      tx.update(roomRef, {
        players: nextPlayers,
        memberUids: nextMembers,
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
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
    if (room.status !== 'waiting' || room.players.length >= room.maxPlayers) return;

    const corners = room.activeCorners ?? getCornersForPlayerCount(room.maxPlayers);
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
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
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
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
    if (room.status !== 'waiting') return;
    if (room.players.length < 2) {
      throw new Error('Se necesitan al menos 2 jugadores para iniciar.');
    }

    const sortedPlayers = [...room.players].sort((a, b) => a.cornerId - b.cornerId);
    const activeCorners = sortedPlayers.map((p) => p.cornerId);
    const boardState = createInitialBoardState(activeCorners);

    const payload: Record<string, unknown> = {
      status: 'playing',
      players: sortedPlayers,
      activeCorners,
      boardState,
      initialBoardState: boardState,
      moveHistory: [],
      currentTurnIndex: 0,
      currentTurnUid: sortedPlayers[0].uid,
      moveCount: 0,
      turnStartedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      expiresAt: futureTimestamp(TTL_PLAYING_MS),
    };
    if (room.gameMode === 'arcane') {
      payload.arcaneState = serializeArcaneStateForFirestore(
        createInitialArcaneState(activeCorners, boardState),
      );
    }
    if (room.gameMode === 'blitz') {
      payload.blitzState = serializeBlitzStateForFirestore(
        createInitialBlitzState(activeCorners, room.blitzSeconds ?? 20),
      );
    }

    tx.update(roomRef, payload);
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
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
    if (room.status !== 'playing') return;
    if (room.moveCount !== params.expectedMoveCount) return;

    const currentPlayer = room.players[room.currentTurnIndex] ?? room.players.find((p) => p.cornerId === room.currentCornerId);
    if (!currentPlayer) return;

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

    const nextTurnIndex = Math.max(
      0,
      room.players.findIndex((p) => p.cornerId === applied.currentCornerId),
    );
    const nextTurnUid = room.players[nextTurnIndex]?.uid ?? room.currentTurnUid;

    const updates: Record<string, unknown> = {
      boardState: applied.boardState,
      currentTurnIndex: nextTurnIndex,
      currentTurnUid: nextTurnUid,
      moveCount: applied.moveCount,
      moveHistory: [...(room.moveHistory ?? []), applied.moveRecord],
      lastMove: applied.lastMove,
      turnStartedAt: serverTimestamp(),
      status: applied.status,
      updatedAt: serverTimestamp(),
    };
    if (room.gameMode === 'arcane' && applied.arcaneState) {
      updates.arcaneState = serializeArcaneStateForFirestore(applied.arcaneState);
    }
    if (room.gameMode === 'blitz' && applied.blitzState) {
      updates.blitzState = serializeBlitzStateForFirestore(applied.blitzState);
    }
    if (applied.status === 'finished') {
      const winner = room.players.find((p) => p.uid === currentPlayer.uid) ?? currentPlayer;
      updates.winnerUid = currentPlayer.uid;
      updates.winnerName = sanitizeDisplayName(winner.name).slice(0, 30);
      updates.endReason = 'normal';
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
    arcaneState: serializeArcaneStateForFirestore(arcaneState),
    updatedAt: serverTimestamp(),
  });
}

export async function resignOnlineRoom(roomCode: string, uid: string): Promise<void> {
  if (!db) return;
  const roomRef = doc(db, 'online_rooms', roomCode);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);

    if (room.status === 'waiting') {
      if (room.hostUid === uid) {
        tx.delete(roomRef);
      } else {
        const nextPlayers = room.players.filter((p) => p.uid !== uid);
        const nextMembers = room.memberUids.filter((id) => id !== uid);
        tx.update(roomRef, {
          players: nextPlayers,
          memberUids: nextMembers,
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (room.status !== 'playing') return;

    const myPlayer = room.players.find((p) => p.uid === uid);
    const nextPlayers = room.players.map((p) =>
      p.uid === uid ? { ...p, resigned: true } : p,
    );
    const prevSurrendered = room.surrenderedUids ?? [];
    const nextSurrendered = prevSurrendered.includes(uid)
      ? prevSurrendered
      : [...prevSurrendered, uid];
    const remaining = countActivePlayers(nextPlayers);

    if (remaining.length <= 1) {
      const winner = remaining[0];
      if (!winner) return;
      tx.update(roomRef, {
        players: nextPlayers,
        surrenderedUids: nextSurrendered,
        status: 'finished',
        winnerUid: winner.uid,
        winnerName: sanitizeDisplayName(winner.name).slice(0, 30),
        endReason: 'resign',
        endedByUid: uid,
        endedByName: sanitizeDisplayName(myPlayer?.name ?? 'Jugador').slice(0, 30),
        expiresAt: futureTimestamp(TTL_FINISHED_MS),
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextCorner =
        myPlayer?.cornerId === room.currentCornerId
          ? findNextActiveCorner(nextPlayers, room.currentCornerId)
          : room.currentCornerId;
      const nextTurnIndex = Math.max(
        0,
        nextPlayers.findIndex((p) => p.cornerId === nextCorner),
      );
      tx.update(roomRef, {
        players: nextPlayers,
        surrenderedUids: nextSurrendered,
        currentTurnIndex: nextTurnIndex,
        currentTurnUid: nextPlayers[nextTurnIndex].uid,
        turnStartedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

/**
 * Ends an active online room immediately for all players (host only).
 * Matches exact Firestore rule `canResignOrTerminate` -> `endReason == 'terminated'`
 * (must NOT include winnerUid or winnerName).
 */
export async function terminateOnlineRoomAsHost(
  roomCode: string,
  hostUid: string,
  hostName: string,
): Promise<void> {
  if (!db) return;
  const roomRef = doc(db, 'online_rooms', roomCode);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists()) return;
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
    if (room.status !== 'playing') return;
    if (room.hostUid !== hostUid) {
      throw new Error('Solo el anfitrión puede terminar la partida de la sala.');
    }
    tx.update(roomRef, {
      status: 'finished',
      endReason: 'terminated',
      endedByUid: hostUid,
      endedByName: sanitizeDisplayName(hostName).slice(0, 30),
      expiresAt: futureTimestamp(TTL_FINISHED_MS),
      updatedAt: serverTimestamp(),
    });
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
    const room = normalizeRoomDoc(snap.data() as Record<string, unknown>);
    if (room.status !== 'playing' || room.gameMode !== 'blitz') return;
    if (room.moveCount !== expectedMoveCount) return;
    if (room.currentCornerId !== timedOutCornerId) return;

    const targetPlayer = room.players.find((p) => p.cornerId === timedOutCornerId);
    if (!targetPlayer) return;

    const nextPlayers = room.players.map((p) =>
      p.cornerId === timedOutCornerId ? { ...p, timedOut: true } : p,
    );
    const prevTimedOut = room.timedOutUids ?? [];
    const nextTimedOut = prevTimedOut.includes(targetPlayer.uid)
      ? prevTimedOut
      : [...prevTimedOut, targetPlayer.uid];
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

    const prevTimeoutCount =
      typeof (snap.data() as Record<string, unknown>).timeoutCount === 'number'
        ? ((snap.data() as Record<string, unknown>).timeoutCount as number)
        : 0;

    if (remaining.length <= 1) {
      const winner = remaining[0];
      if (!winner) return;
      tx.update(roomRef, {
        players: nextPlayers,
        timedOutUids: nextTimedOut,
        blitzState: nextBlitz ? serializeBlitzStateForFirestore(nextBlitz) : undefined,
        status: 'finished',
        winnerUid: winner.uid,
        winnerName: sanitizeDisplayName(winner.name).slice(0, 30),
        endReason: 'timeout',
        endedByUid: targetPlayer.uid,
        endedByName: sanitizeDisplayName(targetPlayer.name).slice(0, 30),
        timeoutCount: prevTimeoutCount + 1,
        lastTimeoutName: sanitizeDisplayName(targetPlayer.name).slice(0, 30),
        expiresAt: futureTimestamp(TTL_FINISHED_MS),
        updatedAt: serverTimestamp(),
      });
    } else {
      const nextCorner = findNextActiveCorner(nextPlayers, timedOutCornerId);
      const nextTurnIndex = Math.max(
        0,
        nextPlayers.findIndex((p) => p.cornerId === nextCorner),
      );
      tx.update(roomRef, {
        players: nextPlayers,
        timedOutUids: nextTimedOut,
        blitzState: nextBlitz ? serializeBlitzStateForFirestore(nextBlitz) : undefined,
        currentTurnIndex: nextTurnIndex,
        currentTurnUid: nextPlayers[nextTurnIndex].uid,
        turnStartedAt: serverTimestamp(),
        timeoutCount: prevTimeoutCount + 1,
        lastTimeoutName: sanitizeDisplayName(targetPlayer.name).slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function heartbeatRoomPresence(roomCode: string, uid: string): Promise<void> {
  if (!db || !roomCode || uid === 'local') return;
  try {
    await updateDoc(doc(db, 'online_rooms', roomCode), {
      [`presence.${uid}`]: { active: true, seenAt: serverTimestamp() },
    });
  } catch {
    // ignore transient offline errors
  }
}

export async function markRoomPresenceInactive(roomCode: string, uid: string): Promise<void> {
  if (!db || !roomCode || uid === 'local') return;
  try {
    await updateDoc(doc(db, 'online_rooms', roomCode), {
      [`presence.${uid}`]: { active: false, seenAt: serverTimestamp() },
    });
  } catch {
    // ignore
  }
}

export async function getMyOnlineRooms(uid: string): Promise<OnlineRoom[]> {
  if (!db || !uid || uid === 'local') return [];
  try {
    const q = query(
      collection(db, 'online_rooms'),
      where('memberUids', 'array-contains', uid),
      limit(15),
    );
    const snap = await getDocs(q);
    const rooms = snap.docs
      .map((d) => normalizeRoomDoc(d.data() as Record<string, unknown>))
      .filter((r) => r.status === 'waiting' || r.status === 'playing');
    rooms.sort((a, b) => {
      const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return rooms;
  } catch (err) {
    logFirestoreError(err, OperationType.LIST, 'online_rooms');
    return [];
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
      const rooms = snap.docs.map((d) => normalizeRoomDoc(d.data() as Record<string, unknown>));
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
  onError?: (err: { code?: string; message: string }) => void,
): Unsubscribe {
  if (!db || !roomCode) return () => {};
  const path = `online_rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'online_rooms', roomCode),
    (snap) => {
      onUpdate(snap.exists() ? normalizeRoomDoc(snap.data() as Record<string, unknown>) : null);
    },
    (err) => {
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied' && onError) {
        onError({ code, message: err.message });
        return;
      }
      logFirestoreError(err, OperationType.GET, path);
      onError?.({ code, message: err.message });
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
      roomCode: room.roomCode,
      mode: room.gameMode,
      previousElo: Math.round(beforeElo),
      newElo: Math.round(afterElo),
      delta: Math.max(-200, Math.min(200, Math.round(afterElo - beforeElo))),
      protectedByEarlyAbandon: Boolean(mine.protectedByEarlyAbandon),
      createdAt: serverTimestamp(),
    });

    const eloField = modeGroup === 'arcane' ? 'eloArcane' : 'eloClassic';
    const gamesField = modeGroup === 'arcane' ? 'gamesArcane' : 'gamesClassic';
    const nextTrophies =
      (typeof u.trophiesCount === 'number' ? u.trophiesCount : 0) + (isWinner ? 1 : 0);

    tx.update(userRef, {
      [eloField]: Math.round(afterElo),
      [gamesField]: Math.round(afterGames),
      trophiesCount: Math.round(nextTrophies),
      updatedAt: serverTimestamp(),
    });

    tx.update(dirRef, {
      trophiesCount: Math.round(nextTrophies),
      updatedAt: serverTimestamp(),
    });

    return receipt;
  });
}

// ---------- ROOM CHAT ----------

export function subscribeRoomMessages(
  roomCode: string,
  onUpdate: (messages: ChatMessage[]) => void,
  onError?: (err: { code?: string; message: string }) => void,
): Unsubscribe {
  if (!db || !roomCode) return () => {};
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
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied' && onError) {
        onError({ code, message: err.message });
        return;
      }
      logFirestoreError(err, OperationType.LIST, path);
      onError?.({ code, message: err.message });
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
  // Exact field from Android firestore.rules: `memberUids`
  const q = query(
    collection(db, 'friendships'),
    where('memberUids', 'array-contains', uid),
    limit(50),
  );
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
  const memberUids: [string, string] =
    me.uid < target.uid ? [me.uid, target.uid] : [target.uid, me.uid];
  await setDoc(doc(db, 'friendships', id), {
    memberUids,
    requesterUid: me.uid,
    recipientUid: target.uid,
    status: 'pending',
    profiles: {
      [me.uid]: {
        name: sanitizeDisplayName(me.displayName),
        avatarId: me.avatarId,
        friendCode: (me.friendCode ?? '').toUpperCase(),
      },
      [target.uid]: {
        name: sanitizeDisplayName(target.displayName),
        avatarId: target.avatarId,
        friendCode: target.friendCode.toUpperCase(),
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
  // Exact Android match_invites rule has NO status field
  const q = query(
    collection(db, 'match_invites'),
    where('toUid', '==', uid),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const invites = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MatchInviteDoc, 'id'>),
        }))
        .filter((inv) => {
          const exp = (inv.expiresAt as { toMillis?: () => number } | undefined)?.toMillis?.();
          return exp === undefined || exp > now;
        });
      onUpdate(invites);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, 'match_invites');
    },
  );
}

export async function sendMatchInvite(params: {
  roomCode: string;
  gameMode: GameMode;
  maxPlayers: number;
  from: UserProfile;
  toUid: string;
}): Promise<void> {
  if (!db) return;
  // Exact deterministic doc ID required by Android isValidMatchInvite: `${roomCode}__${toUid}`
  const inviteId = `${params.roomCode}__${params.toUid}`;
  await setDoc(doc(db, 'match_invites', inviteId), {
    roomCode: params.roomCode,
    fromUid: params.from.uid,
    fromName: sanitizeDisplayName(params.from.displayName),
    fromAvatarId: params.from.avatarId,
    toUid: params.toUid,
    gameMode: params.gameMode,
    maxPlayers: params.maxPlayers,
    createdAt: serverTimestamp(),
    expiresAt: futureTimestamp(TTL_WAITING_MS),
  });
}

export async function respondMatchInvite(inviteId: string): Promise<void> {
  if (!db) return;
  // Android rules allow recipient to delete accepted/declined invites
  await deleteDoc(doc(db, 'match_invites', inviteId));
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
    where('memberUids', 'array-contains', uidA),
    limit(80),
  );
  const path = `direct_chats/${id}/messages`;
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }));
      msgs.sort((a, b) => {
        const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return ta - tb;
      });
      onUpdate(msgs);
    },
    (err) => {
      logFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function sendDirectMessage(params: {
  sender: UserProfile;
  peerUid: string;
  peerName?: string;
  peerAvatarId?: AvatarId;
  text: string;
}): Promise<void> {
  if (!db) return;
  const trimmed = params.text.trim().slice(0, 240);
  if (!trimmed) return;
  const id = pairDocId(params.sender.uid, params.peerUid);
  const memberUids: [string, string] =
    params.sender.uid < params.peerUid
      ? [params.sender.uid, params.peerUid]
      : [params.peerUid, params.sender.uid];

  const chatRef = doc(db, 'direct_chats', id);
  const existing = await getDoc(chatRef);
  const profiles: Record<string, { name: string; avatarId: AvatarId }> = {
    [params.sender.uid]: {
      name: sanitizeDisplayName(params.sender.displayName),
      avatarId: params.sender.avatarId,
    },
    [params.peerUid]: {
      name: sanitizeDisplayName(params.peerName ?? 'Jugador'),
      avatarId: params.peerAvatarId ?? 'moon',
    },
  };

  if (existing.exists()) {
    const existingProfiles = existing.data()?.profiles as
      | Record<string, { name: string; avatarId: AvatarId }>
      | undefined;
    if (existingProfiles?.[params.peerUid] && !params.peerName) {
      profiles[params.peerUid] = existingProfiles[params.peerUid];
    }
    await updateDoc(chatRef, {
      profiles,
      lastMessageText: trimmed,
      lastSenderUid: params.sender.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(chatRef, {
      memberUids,
      profiles,
      lastMessageText: trimmed,
      lastSenderUid: params.sender.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await addDoc(collection(db, 'direct_chats', id, 'messages'), {
    chatId: id,
    memberUids,
    senderUid: params.sender.uid,
    senderName: sanitizeDisplayName(params.sender.displayName),
    senderAvatarId: params.sender.avatarId,
    text: trimmed,
    createdAt: serverTimestamp(),
  });
}
