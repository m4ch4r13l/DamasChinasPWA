export type CornerId = 0 | 1 | 2 | 3 | 4 | 5;

export type GameMode = 'classic' | 'blitz' | 'arcane';

export type CpuDifficulty = 'easy' | 'medium' | 'hard';

export type UiThemeId =
  | 'classic_gold'
  | 'royal_navy'
  | 'forest_emerald'
  | 'velvet_rose'
  | 'obsidian_neon'
  | 'light_minimal';

export type BoardThemeId =
  | 'IMPERIAL_WALNUT'
  | 'OBSIDIAN_JADE'
  | 'ROYAL_MARBLE'
  | 'IMPERIAL_JADE'
  | 'LAPIS_LAZULI'
  | 'TERRACOTTA'
  | 'AMBER'
  | 'CYBERPUNK'
  | 'GALAXY'
  | 'PARCHMENT'
  | 'GLACIER'
  | 'ROSE_QUARTZ'
  | 'SAKURA'
  | 'LAVENDER'
  | 'ENCHANTED_GARDEN';

export type PieceStyleId =
  | 'cat_eye'
  | 'faceted_gem'
  | 'royal_pawn'
  | 'cosmic_orb'
  | 'pearl'
  | 'medallion'
  | 'rune'
  | 'pyramid'
  | 'planet'
  | 'dewdrop'
  | 'gear'
  | 'flower'
  | 'heart'
  | 'butterfly'
  | 'bow';

export type AnimationSpeed = 'slow' | 'normal' | 'fast';

export type AvatarId =
  | 'crown'
  | 'star'
  | 'flame'
  | 'diamond'
  | 'bolt'
  | 'shield'
  | 'moon'
  | 'lotus'
  | 'compass'
  | 'paw';

export type ArcanePowerType =
  | 'freeze'
  | 'wall'
  | 'shield'
  | 'phantom'
  | 'double_step'
  | 'shove_jump'
  | 'decoy'
  | 'skip';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface Hole extends AxialCoord {
  s: number;
  index: number;
  key: string;
  x: number;
  y: number;
  homeCorner: CornerId | null;
}

export interface MoveRecord {
  p: CornerId;
  from: number;
  to: number;
  path: number[];
}

export interface LastMoveInfo {
  fromQ: number;
  fromR: number;
  toQ: number;
  toR: number;
  playerSlot: CornerId;
  path: string[];
}

export interface ArcaneRune {
  coord: string; // "q,r"
  type: ArcanePowerType;
  turnsLeft: number;
}

export interface ArcaneWall {
  coord: string; // "q,r"
  ownerCorner: CornerId;
  turnsLeft: number;
}

export interface ArcaneFrozenEntry {
  coord: string; // "q,r"
  turnsLeft: number;
}

export interface ArcaneEvent {
  seq: number;
  type: ArcanePowerType | 'rune_pickup' | 'rune_spawn';
  playerSlot: CornerId;
  targetCoord?: string;
  label: string;
}

export interface ArcaneState {
  runes: ArcaneRune[];
  inventories: Record<string, ArcanePowerType[]>;
  frozen: Record<string, number>; // "q,r" -> turnsLeft
  walls: Record<string, number>; // "q,r" -> turnsLeft
  shields: Record<string, number>; // "q,r" -> turnsLeft
  skipped: number[]; // cornerIds to skip next turn
  phantom: number[]; // cornerIds with phantom active this turn
  doubleStep: number[]; // cornerIds with double step ready/active
  doubleFirst: number | null; // cornerId currently on 1st step of double_step
  shoveJump: number[]; // cornerIds with shove jump active
  spawnTurns: number; // turns until next rune respawn
  seq: number;
  decoy: string | null; // "q,r" or null
  lastEvent: ArcaneEvent | null;
}

export interface BlitzState {
  perPlayerSeconds: 10 | 20 | 30;
  clocksMs: Record<string, number>; // cornerId string -> remaining ms
  stones: string[]; // "q,r" neutral stones placed when a player times out in 3+ player games
  turnStartedAtMs: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  uiTheme: UiThemeId;
  boardTheme: BoardThemeId;
  pieceStyle: PieceStyleId;
  cpuDifficulty: CpuDifficulty;
  animationsEnabled: boolean;
  animationSpeed: AnimationSpeed;
  soundEnabled: boolean;
  soundVolumePercent: number;
  vibrationEnabled: boolean;
  trophiesCount: number;
  eloClassic: number;
  gamesClassic: number;
  eloArcane: number;
  gamesArcane: number;
  friendCode?: string;
  updatedAt?: unknown;
}

export interface PlayerDirectoryEntry {
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  friendCode: string;
  trophiesCount: number;
  updatedAt?: unknown;
}

export interface RoomPlayer {
  uid: string;
  name: string;
  cornerId: CornerId;
  isBot?: boolean;
  avatarId?: AvatarId;
  elo?: number;
  eloGames?: number;
  resigned?: boolean;
  timedOut?: boolean;
  ready?: boolean;
}

export interface RoomPresenceEntry {
  active: boolean;
  seenAt: number | { toMillis?: () => number };
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface OnlineRoom {
  roomCode: string;
  hostUid: string;
  status: RoomStatus;
  isPublic: boolean;
  gameMode: GameMode;
  turnTimer: number; // 0 or 60 (forced 0 in blitz)
  blitzSeconds?: 10 | 20 | 30;
  cpuDifficulty?: CpuDifficulty;
  activeCorners?: CornerId[];
  maxPlayers: 2 | 3 | 4 | 5 | 6;
  players: RoomPlayer[];
  memberUids: string[];
  boardState: string; // "" in waiting, 121 chars in playing/finished
  initialBoardState?: string;
  currentTurnIndex: number;
  currentTurnUid: string;
  currentCornerId: CornerId; // derived from players[currentTurnIndex].cornerId for UI
  moveCount: number;
  moveHistory?: MoveRecord[];
  lastMove?: LastMoveInfo | null;
  surrenderedUids?: string[];
  timedOutUids?: string[];
  winnerUid?: string | null;
  winnerName?: string | null;
  winnerCornerId?: CornerId | null;
  endReason?: 'normal' | 'resign' | 'timeout' | 'terminated';
  endedByUid?: string;
  endedByName?: string;
  forcedEnd?: boolean;
  arcaneState: ArcaneState | null;
  blitzState: BlitzState | null;
  presence?: Record<string, RoomPresenceEntry>;
  readyMap?: Record<string, boolean>;
  rematchRoomCode?: string | null;
  turnStartedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  expiresAt?: unknown;
}

export interface ChatMessage {
  id: string;
  roomCode?: string;
  senderUid: string;
  senderName: string;
  senderCornerId?: CornerId;
  senderAvatarId?: AvatarId;
  text: string;
  createdAt?: unknown;
}

export interface FriendshipProfileEntry {
  name: string;
  avatarId: AvatarId;
  friendCode: string;
}

export interface FriendshipDoc {
  id: string;
  memberUids: [string, string];
  requesterUid: string;
  recipientUid: string;
  status: 'pending' | 'accepted';
  profiles: Record<string, FriendshipProfileEntry>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchInviteDoc {
  id: string;
  roomCode: string;
  fromUid: string;
  fromName: string;
  fromAvatarId: AvatarId;
  toUid: string;
  gameMode: GameMode;
  maxPlayers: number;
  createdAt?: unknown;
  expiresAt?: unknown;
}

export interface EloSettlementResult {
  uid: string;
  modeGroup: 'classic' | 'arcane';
  beforeElo: number;
  afterElo: number;
  delta: number;
  beforeGames: number;
  afterGames: number;
  protectedByEarlyAbandon: boolean;
  isWinner: boolean;
  roomCode: string;
}

export interface LocalGameConfig {
  mode: 'local' | 'cpu';
  gameMode: GameMode;
  playerCount: 2 | 3 | 4 | 5 | 6;
  humanCount: number; // 1 for vs CPU, playerCount for local pass-and-play
  cpuDifficulty: CpuDifficulty;
  turnTimer: 0 | 60;
  blitzSeconds: 10 | 20 | 30;
  playerNames?: string[];
}
