import type {
  ArcanePowerType,
  ArcaneRune,
  ArcaneState,
  BlitzState,
  CornerId,
  GameMode,
  LastMoveInfo,
  MoveRecord,
  RoomPlayer,
} from '../types/game';
import {
  CORNER_HOLES,
  EMPTY_CHAR,
  HEX_DIRECTIONS,
  HOLE_BY_KEY,
  HOLE_INDEX_BY_KEY,
  INNER_RUNE_HOLES,
  SORTED_HOLES,
  coordKey,
  distanceToGoal,
  getOppositeCorner,
  movePieceOnBoard,
} from './board';
import { ARCANE_POWER_META } from './constants';

export interface ValidMoveOption {
  toKey: string;
  toIndex: number;
  pathKeys: string[]; // includes startKey ... toKey
  pathIndices: number[];
  isJump: boolean;
  closerJumpCount: number;
}

export const ALL_ARCANE_POWERS: ArcanePowerType[] = [
  'freeze',
  'wall',
  'shield',
  'phantom',
  'double_step',
  'shove_jump',
  'decoy',
  'skip',
];

export const MAX_ARCANE_RUNES = 5;
export const RUNE_DURATION_ROUNDS = 4;
export const RUNE_RESPAWN_ROUNDS = 3;
export const MAX_INVENTORY_SIZE = 2;

export function createInitialArcaneState(activeCorners: CornerId[], boardState: string): ArcaneState {
  const inventories: Record<string, ArcanePowerType[]> = {};
  for (const c of activeCorners) {
    inventories[String(c)] = [];
  }
  const state: ArcaneState = {
    runes: [],
    inventories,
    frozen: {},
    walls: {},
    shields: {},
    skipped: [],
    phantom: [],
    doubleStep: [],
    doubleFirst: null,
    shoveJump: [],
    spawnTurns: RUNE_RESPAWN_ROUNDS,
    seq: 0,
    decoy: null,
    lastEvent: null,
  };
  return spawnRunesIfNeeded(state, boardState, 3);
}

export function createInitialBlitzState(
  activeCorners: CornerId[],
  perPlayerSeconds: 10 | 20 | 30,
): BlitzState {
  const clocksMs: Record<string, number> = {};
  for (const c of activeCorners) {
    clocksMs[String(c)] = perPlayerSeconds * 1000;
  }
  return {
    perPlayerSeconds,
    clocksMs,
    stones: [],
    turnStartedAtMs: Date.now(),
  };
}

function isOccupiedByPiece(boardState: string, key: string): boolean {
  const idx = HOLE_INDEX_BY_KEY.get(key);
  if (idx === undefined) return false;
  return boardState[idx] !== EMPTY_CHAR;
}

export function isWallAt(arcaneState: ArcaneState | null | undefined, key: string): boolean {
  if (!arcaneState) return false;
  return (arcaneState.walls[key] ?? 0) > 0;
}

export function isFrozenAt(arcaneState: ArcaneState | null | undefined, key: string): boolean {
  if (!arcaneState) return false;
  return (arcaneState.frozen[key] ?? 0) > 0;
}

export function isShieldedAt(arcaneState: ArcaneState | null | undefined, key: string): boolean {
  if (!arcaneState) return false;
  return (arcaneState.shields[key] ?? 0) > 0;
}

export function isStoneAt(blitzState: BlitzState | null | undefined, key: string): boolean {
  if (!blitzState) return false;
  return blitzState.stones.includes(key);
}

export function isJumpableBlocker(
  boardState: string,
  key: string,
  arcaneState: ArcaneState | null | undefined,
  blitzState: BlitzState | null | undefined,
  canCrossWall: boolean,
): boolean {
  if (isWallAt(arcaneState, key)) return canCrossWall;
  if (isOccupiedByPiece(boardState, key)) return true; // includes frozen pieces
  if (isStoneAt(blitzState, key)) return true;
  if (arcaneState?.decoy === key) return true;
  return false;
}

export function isLandingFree(
  boardState: string,
  key: string,
  arcaneState: ArcaneState | null | undefined,
  blitzState: BlitzState | null | undefined,
): boolean {
  if (!HOLE_BY_KEY.has(key)) return false;
  if (isOccupiedByPiece(boardState, key)) return false;
  if (isWallAt(arcaneState, key)) return false;
  if (isStoneAt(blitzState, key)) return false;
  if (arcaneState?.decoy === key) return false;
  return true;
}

/**
 * BFS legal moves from a selected piece:
 * - Single step to adjacent free hole
 * - Multi-jump chain over any piece (including frozen), stone, or decoy
 * - Walls block jumping and landing (unless phantom power is active for this corner)
 * - No revisiting coordinates in a chain
 */
export function getLegalMovesForPiece(
  boardState: string,
  fromKey: string,
  cornerId: CornerId,
  arcaneState?: ArcaneState | null,
  blitzState?: BlitzState | null,
): Map<string, ValidMoveOption> {
  const result = new Map<string, ValidMoveOption>();
  const fromHole = HOLE_BY_KEY.get(fromKey);
  if (!fromHole) return result;
  if (boardState[fromHole.index] !== String(cornerId)) return result;
  if (isFrozenAt(arcaneState, fromKey)) return result;

  const canCrossWall = Boolean(arcaneState?.phantom.includes(cornerId));

  // 1. Adjacent single steps
  for (const dir of HEX_DIRECTIONS) {
    const nk = coordKey(fromHole.q + dir.q, fromHole.r + dir.r);
    if (isLandingFree(boardState, nk, arcaneState, blitzState)) {
      const nHole = HOLE_BY_KEY.get(nk)!;
      result.set(nk, {
        toKey: nk,
        toIndex: nHole.index,
        pathKeys: [fromKey, nk],
        pathIndices: [fromHole.index, nHole.index],
        isJump: false,
        closerJumpCount: 0,
      });
    }
  }

  // 2. Multi-jump BFS
  interface QueueNode {
    key: string;
    pathKeys: string[];
    closerJumpCount: number;
  }

  const visited = new Set<string>([fromKey]);
  const queue: QueueNode[] = [{ key: fromKey, pathKeys: [fromKey], closerJumpCount: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curHole = HOLE_BY_KEY.get(cur.key)!;
    const curDist = distanceToGoal(cornerId, cur.key);

    for (const dir of HEX_DIRECTIONS) {
      const midKey = coordKey(curHole.q + dir.q, curHole.r + dir.r);
      const landKey = coordKey(curHole.q + dir.q * 2, curHole.r + dir.r * 2);

      if (!HOLE_BY_KEY.has(midKey) || !HOLE_BY_KEY.has(landKey)) continue;
      if (visited.has(landKey)) continue;
      if (!isJumpableBlocker(boardState, midKey, arcaneState, blitzState, canCrossWall)) continue;
      if (!isLandingFree(boardState, landKey, arcaneState, blitzState)) continue;

      visited.add(landKey);
      const landHole = HOLE_BY_KEY.get(landKey)!;
      const landDist = distanceToGoal(cornerId, landKey);
      const nextCloser = cur.closerJumpCount + (landDist < curDist ? 1 : 0);
      const nextPath = [...cur.pathKeys, landKey];

      result.set(landKey, {
        toKey: landKey,
        toIndex: landHole.index,
        pathKeys: nextPath,
        pathIndices: nextPath.map((k) => HOLE_INDEX_BY_KEY.get(k)!),
        isJump: true,
        closerJumpCount: nextCloser,
      });

      queue.push({ key: landKey, pathKeys: nextPath, closerJumpCount: nextCloser });
    }
  }

  return result;
}

export function getAllLegalMovesForCorner(
  boardState: string,
  cornerId: CornerId,
  arcaneState?: ArcaneState | null,
  blitzState?: BlitzState | null,
): Array<{ fromKey: string; fromIndex: number; move: ValidMoveOption }> {
  const all: Array<{ fromKey: string; fromIndex: number; move: ValidMoveOption }> = [];
  const ch = String(cornerId);
  for (const hole of SORTED_HOLES) {
    if (boardState[hole.index] === ch) {
      const moves = getLegalMovesForPiece(boardState, hole.key, cornerId, arcaneState, blitzState);
      for (const m of moves.values()) {
        all.push({ fromKey: hole.key, fromIndex: hole.index, move: m });
      }
    }
  }
  return all;
}

export function hasWon(boardState: string, cornerId: CornerId): boolean {
  const goalCorner = getOppositeCorner(cornerId);
  const goalHoles = CORNER_HOLES[goalCorner];
  const ch = String(cornerId);
  for (const h of goalHoles) {
    if (boardState[h.index] !== ch) return false;
  }
  return true;
}

export function findNextActiveCorner(
  players: RoomPlayer[],
  currentCornerId: CornerId,
): CornerId {
  const sorted = [...players].sort((a, b) => a.cornerId - b.cornerId);
  const curIdx = sorted.findIndex((p) => p.cornerId === currentCornerId);
  for (let offset = 1; offset <= sorted.length; offset++) {
    const candidate = sorted[(curIdx + offset) % sorted.length];
    if (!candidate.resigned && !candidate.timedOut) {
      return candidate.cornerId;
    }
  }
  return currentCornerId;
}

export function countActivePlayers(players: RoomPlayer[]): RoomPlayer[] {
  return players.filter((p) => !p.resigned && !p.timedOut);
}

export function spawnRunesIfNeeded(
  state: ArcaneState,
  boardState: string,
  desiredCount = 2,
): ArcaneState {
  const nextRunes = [...state.runes];
  if (nextRunes.length >= MAX_ARCANE_RUNES) {
    return state;
  }
  const taken = new Set<string>(nextRunes.map((r) => r.coord));
  const candidates = INNER_RUNE_HOLES.filter(
    (h) =>
      boardState[h.index] === EMPTY_CHAR &&
      !taken.has(h.key) &&
      !isWallAt(state, h.key) &&
      state.decoy !== h.key,
  );
  // Shuffle candidates
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  let added = 0;
  for (const hole of candidates) {
    if (nextRunes.length >= MAX_ARCANE_RUNES || added >= desiredCount) break;
    const type = ALL_ARCANE_POWERS[Math.floor(Math.random() * ALL_ARCANE_POWERS.length)];
    nextRunes.push({
      coord: hole.key,
      type,
      turnsLeft: RUNE_DURATION_ROUNDS,
    });
    added++;
  }
  return {
    ...state,
    runes: nextRunes,
    spawnTurns: RUNE_RESPAWN_ROUNDS,
  };
}

function decrementMap(rec: Record<string, number>): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (v > 1) next[k] = v - 1;
  }
  return next;
}

export function advanceArcaneRoundCounters(
  arcaneState: ArcaneState,
  boardState: string,
): ArcaneState {
  const nextRunes: ArcaneRune[] = arcaneState.runes
    .map((r) => ({ ...r, turnsLeft: r.turnsLeft - 1 }))
    .filter((r) => r.turnsLeft > 0);

  let next: ArcaneState = {
    ...arcaneState,
    runes: nextRunes,
    frozen: decrementMap(arcaneState.frozen),
    walls: decrementMap(arcaneState.walls),
    shields: decrementMap(arcaneState.shields),
    spawnTurns: Math.max(0, arcaneState.spawnTurns - 1),
  };

  if (next.spawnTurns === 0 || next.runes.length === 0) {
    next = spawnRunesIfNeeded(next, boardState, 2);
  }
  return next;
}

export function useArcanePower(
  arcaneState: ArcaneState,
  boardState: string,
  players: RoomPlayer[],
  casterCornerId: CornerId,
  powerType: ArcanePowerType,
  targetKey?: string,
): { nextState: ArcaneState; ok: boolean; error?: string } {
  const invKey = String(casterCornerId);
  const currentInv = [...(arcaneState.inventories[invKey] ?? [])];
  const powerIdx = currentInv.indexOf(powerType);
  if (powerIdx === -1) return { nextState: arcaneState, ok: false, error: 'No tienes ese poder.' };

  const next: ArcaneState = {
    ...arcaneState,
    inventories: { ...arcaneState.inventories },
    frozen: { ...arcaneState.frozen },
    walls: { ...arcaneState.walls },
    shields: { ...arcaneState.shields },
    skipped: [...arcaneState.skipped],
    phantom: [...arcaneState.phantom],
    doubleStep: [...arcaneState.doubleStep],
    shoveJump: [...arcaneState.shoveJump],
    seq: arcaneState.seq + 1,
  };

  const meta = ARCANE_POWER_META[powerType];

  if (powerType === 'phantom') {
    if (!next.phantom.includes(casterCornerId)) next.phantom.push(casterCornerId);
  } else if (powerType === 'double_step') {
    if (!next.doubleStep.includes(casterCornerId)) next.doubleStep.push(casterCornerId);
  } else if (powerType === 'shove_jump') {
    if (!next.shoveJump.includes(casterCornerId)) next.shoveJump.push(casterCornerId);
  } else if (powerType === 'skip') {
    const targetCorner = findNextActiveCorner(players, casterCornerId);
    if (!next.skipped.includes(targetCorner)) next.skipped.push(targetCorner);
  } else if (powerType === 'freeze') {
    if (!targetKey || !HOLE_BY_KEY.has(targetKey)) {
      return { nextState: arcaneState, ok: false, error: 'Elige una ficha rival.' };
    }
    const idx = HOLE_INDEX_BY_KEY.get(targetKey)!;
    const owner = boardState[idx];
    if (owner === EMPTY_CHAR || owner === String(casterCornerId)) {
      return { nextState: arcaneState, ok: false, error: 'Debe ser una ficha rival.' };
    }
    if (isShieldedAt(next, targetKey)) {
      delete next.shields[targetKey];
    } else {
      next.frozen[targetKey] = 2;
    }
  } else if (powerType === 'shield') {
    if (!targetKey || !HOLE_BY_KEY.has(targetKey)) {
      return { nextState: arcaneState, ok: false, error: 'Elige una ficha propia.' };
    }
    const idx = HOLE_INDEX_BY_KEY.get(targetKey)!;
    if (boardState[idx] !== String(casterCornerId)) {
      return { nextState: arcaneState, ok: false, error: 'Debe ser una ficha propia.' };
    }
    next.shields[targetKey] = 4;
  } else if (powerType === 'wall') {
    if (!targetKey || !HOLE_BY_KEY.has(targetKey)) {
      return { nextState: arcaneState, ok: false, error: 'Elige una casilla vacía.' };
    }
    const idx = HOLE_INDEX_BY_KEY.get(targetKey)!;
    if (boardState[idx] !== EMPTY_CHAR || isWallAt(next, targetKey)) {
      return { nextState: arcaneState, ok: false, error: 'Casilla ocupada.' };
    }
    next.walls[targetKey] = 3;
  } else if (powerType === 'decoy') {
    if (!targetKey || !HOLE_BY_KEY.has(targetKey)) {
      return { nextState: arcaneState, ok: false, error: 'Elige una casilla vacía.' };
    }
    const idx = HOLE_INDEX_BY_KEY.get(targetKey)!;
    if (boardState[idx] !== EMPTY_CHAR || isWallAt(next, targetKey)) {
      return { nextState: arcaneState, ok: false, error: 'Casilla ocupada.' };
    }
    next.decoy = targetKey;
  }

  currentInv.splice(powerIdx, 1);
  next.inventories[invKey] = currentInv;
  next.lastEvent = {
    seq: next.seq,
    type: powerType,
    playerSlot: casterCornerId,
    targetCoord: targetKey,
    label: meta.name,
  };

  return { nextState: next, ok: true };
}

export function spawnBlitzTimeoutStones(
  boardState: string,
  blitzState: BlitzState,
  count = 3,
): BlitzState {
  const taken = new Set(blitzState.stones);
  const candidates = INNER_RUNE_HOLES.filter(
    (h) => boardState[h.index] === EMPTY_CHAR && !taken.has(h.key),
  );
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const added = candidates.slice(0, count).map((h) => h.key);
  return {
    ...blitzState,
    stones: [...blitzState.stones, ...added],
  };
}

export interface AppliedMoveResult {
  boardState: string;
  currentCornerId: CornerId;
  moveCount: number;
  moveRecord: MoveRecord;
  lastMove: LastMoveInfo;
  winnerCornerId: CornerId | null;
  winnerUid: string | null;
  status: 'playing' | 'finished';
  arcaneState: ArcaneState | null;
  blitzState: BlitzState | null;
  blitzBonusSeconds: number;
  pickedRune: ArcanePowerType | null;
  extraTurn: boolean;
}

export function applyValidatedMove(params: {
  boardState: string;
  players: RoomPlayer[];
  gameMode: GameMode;
  currentCornerId: CornerId;
  moveCount: number;
  fromKey: string;
  move: ValidMoveOption;
  arcaneState: ArcaneState | null;
  blitzState: BlitzState | null;
  elapsedMs?: number;
}): AppliedMoveResult {
  const {
    boardState,
    players,
    gameMode,
    currentCornerId,
    moveCount,
    fromKey,
    move,
    arcaneState,
    blitzState,
    elapsedMs = 0,
  } = params;

  const fromHole = HOLE_BY_KEY.get(fromKey)!;
  const toHole = HOLE_BY_KEY.get(move.toKey)!;
  const nextBoard = movePieceOnBoard(boardState, fromHole.index, toHole.index);

  const moveRecord: MoveRecord = {
    p: currentCornerId,
    from: fromHole.index,
    to: toHole.index,
    path: move.pathIndices,
  };

  const lastMove: LastMoveInfo = {
    fromQ: fromHole.q,
    fromR: fromHole.r,
    toQ: toHole.q,
    toR: toHole.r,
    playerSlot: currentCornerId,
    path: move.pathKeys,
  };

  const nextMoveCount = moveCount + 1;

  // Arcane updates
  let nextArcane: ArcaneState | null = arcaneState
    ? {
        ...arcaneState,
        runes: [...arcaneState.runes],
        inventories: { ...arcaneState.inventories },
        frozen: { ...arcaneState.frozen },
        walls: { ...arcaneState.walls },
        shields: { ...arcaneState.shields },
        skipped: [...arcaneState.skipped],
        phantom: arcaneState.phantom.filter((c) => c !== currentCornerId),
        doubleStep: [...arcaneState.doubleStep],
        shoveJump: arcaneState.shoveJump.filter((c) => c !== currentCornerId),
      }
    : null;

  let pickedRune: ArcanePowerType | null = null;
  let extraTurn = false;

  if (nextArcane) {
    // Move shield with piece if present
    if (nextArcane.shields[fromKey]) {
      nextArcane.shields[move.toKey] = nextArcane.shields[fromKey];
      delete nextArcane.shields[fromKey];
    }

    // Check rune pickup along path or landing
    const runeIdx = nextArcane.runes.findIndex((r) => move.pathKeys.includes(r.coord));
    if (runeIdx !== -1) {
      const picked = nextArcane.runes[runeIdx];
      const invKey = String(currentCornerId);
      const inv = [...(nextArcane.inventories[invKey] ?? [])];
      if (inv.length < MAX_INVENTORY_SIZE) {
        inv.push(picked.type);
        nextArcane.inventories[invKey] = inv;
        nextArcane.runes.splice(runeIdx, 1);
        pickedRune = picked.type;
        nextArcane.seq += 1;
        nextArcane.lastEvent = {
          seq: nextArcane.seq,
          type: 'rune_pickup',
          playerSlot: currentCornerId,
          targetCoord: picked.coord,
          label: ARCANE_POWER_META[picked.type].name,
        };
      }
    }

    // Handle double step power
    if (nextArcane.doubleStep.includes(currentCornerId) && nextArcane.doubleFirst === null) {
      nextArcane.doubleFirst = currentCornerId;
      extraTurn = true;
    } else if (nextArcane.doubleFirst === currentCornerId) {
      nextArcane.doubleFirst = null;
      nextArcane.doubleStep = nextArcane.doubleStep.filter((c) => c !== currentCornerId);
    }

    // Clear decoy if owner completed a turn? Keep simple: decoy clears when a full round passes
  }

  // Blitz clock bonus: +5s per jump strictly closer to goal, max +15s per turn
  let blitzBonusSeconds = 0;
  let nextBlitz: BlitzState | null = blitzState
    ? { ...blitzState, clocksMs: { ...blitzState.clocksMs } }
    : null;

  if (gameMode === 'blitz' && nextBlitz) {
    const key = String(currentCornerId);
    const remaining = Math.max(0, (nextBlitz.clocksMs[key] ?? nextBlitz.perPlayerSeconds * 1000) - elapsedMs);
    blitzBonusSeconds = Math.min(15, move.closerJumpCount * 5);
    nextBlitz.clocksMs[key] = remaining + blitzBonusSeconds * 1000;
    nextBlitz.turnStartedAtMs = Date.now();
  }

  // Check victory
  const winnerFound = hasWon(nextBoard, currentCornerId);
  if (winnerFound) {
    const winnerPlayer = players.find((p) => p.cornerId === currentCornerId);
    return {
      boardState: nextBoard,
      currentCornerId,
      moveCount: nextMoveCount,
      moveRecord,
      lastMove,
      winnerCornerId: currentCornerId,
      winnerUid: winnerPlayer?.uid ?? null,
      status: 'finished',
      arcaneState: nextArcane,
      blitzState: nextBlitz,
      blitzBonusSeconds,
      pickedRune,
      extraTurn: false,
    };
  }

  // Determine next active corner
  let nextCorner = extraTurn ? currentCornerId : findNextActiveCorner(players, currentCornerId);

  // Skip turn handling in Arcane mode
  if (!extraTurn && nextArcane) {
    let guard = 0;
    while (nextArcane.skipped.includes(nextCorner) && guard < 6) {
      nextArcane.skipped = nextArcane.skipped.filter((c) => c !== nextCorner);
      nextCorner = findNextActiveCorner(players, nextCorner);
      guard++;
    }
    // Advance round counters when a full cycle completes
    const activeCount = Math.max(1, countActivePlayers(players).length);
    if (nextMoveCount % activeCount === 0) {
      nextArcane = advanceArcaneRoundCounters(nextArcane, nextBoard);
      // Expire decoy occasionally on round completion
      if (nextArcane.spawnTurns === RUNE_RESPAWN_ROUNDS - 1 && nextArcane.decoy) {
        nextArcane.decoy = null;
      }
    }
  }

  return {
    boardState: nextBoard,
    currentCornerId: nextCorner,
    moveCount: nextMoveCount,
    moveRecord,
    lastMove,
    winnerCornerId: null,
    winnerUid: null,
    status: 'playing',
    arcaneState: nextArcane,
    blitzState: nextBlitz,
    blitzBonusSeconds,
    pickedRune,
    extraTurn,
  };
}
