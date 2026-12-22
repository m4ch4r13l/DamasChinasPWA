import type { AxialCoord, CornerId, Hole } from '../types/game';
import { CORNER_COLORS } from './constants';

export const HEX_DIRECTIONS: ReadonlyArray<AxialCoord> = [
  { q: 1, r: 0 },
  { q: -1, r: 0 },
  { q: 0, r: 1 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: -1, r: 1 },
];

export const BOARD_SIZE = 121;
export const EMPTY_CHAR = '.';

export function coordKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseCoordKey(key: string): AxialCoord {
  const [qStr, rStr] = key.split(',');
  return { q: Number(qStr), r: Number(rStr) };
}

export function isValidHole(q: number, r: number): boolean {
  const s = -q - r;
  const aq = Math.abs(q);
  const ar = Math.abs(r);
  const as = Math.abs(s);
  if (aq > 8 || ar > 8 || as > 8) return false;
  const withinFour = (aq <= 4 ? 1 : 0) + (ar <= 4 ? 1 : 0) + (as <= 4 ? 1 : 0);
  return withinFour >= 2;
}

export function getHomeCorner(q: number, r: number): CornerId | null {
  const s = -q - r;
  if (r > 4) return 0; // BOTTOM tip (-4, 8)
  if (q < -4) return 1; // BOTTOM_LEFT tip (-8, 4)
  if (s > 4) return 2; // TOP_LEFT tip (-4, -4)
  if (r < -4) return 3; // TOP tip (4, -8)
  if (q > 4) return 4; // TOP_RIGHT tip (8, -4)
  if (s < -4) return 5; // BOTTOM_RIGHT tip (4, 4)
  return null;
}

export function isCenterHole(q: number, r: number): boolean {
  const s = -q - r;
  return Math.abs(q) <= 4 && Math.abs(r) <= 4 && Math.abs(s) <= 4;
}

export function getOppositeCorner(cornerId: CornerId): CornerId {
  return ((cornerId + 3) % 6) as CornerId;
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

export function projectAxial(q: number, r: number): { x: number; y: number } {
  return {
    x: Math.sqrt(3) * (q + r * 0.5),
    y: 1.5 * r,
  };
}

export function getBoardRotationDeg(viewerCornerId: CornerId): number {
  return (-60 * viewerCornerId + 360) % 360;
}

// Canonical sorted list of all 121 holes: r ascending, then q ascending
export const SORTED_HOLES: readonly Hole[] = (() => {
  const raw: Array<{ q: number; r: number }> = [];
  for (let r = -8; r <= 8; r++) {
    for (let q = -8; q <= 8; q++) {
      if (isValidHole(q, r)) {
        raw.push({ q, r });
      }
    }
  }
  raw.sort((a, b) => (a.r !== b.r ? a.r - b.r : a.q - b.q));
  return raw.map((coord, index) => {
    const pos = projectAxial(coord.q, coord.r);
    return {
      q: coord.q,
      r: coord.r,
      s: -coord.q - coord.r,
      index,
      key: coordKey(coord.q, coord.r),
      x: pos.x,
      y: pos.y,
      homeCorner: getHomeCorner(coord.q, coord.r),
    };
  });
})();

export const HOLE_BY_KEY: ReadonlyMap<string, Hole> = new Map(
  SORTED_HOLES.map((hole) => [hole.key, hole]),
);

export const HOLE_INDEX_BY_KEY: ReadonlyMap<string, number> = new Map(
  SORTED_HOLES.map((hole) => [hole.key, hole.index]),
);

export const CORNER_HOLES: Record<CornerId, readonly Hole[]> = {
  0: SORTED_HOLES.filter((h) => h.homeCorner === 0),
  1: SORTED_HOLES.filter((h) => h.homeCorner === 1),
  2: SORTED_HOLES.filter((h) => h.homeCorner === 2),
  3: SORTED_HOLES.filter((h) => h.homeCorner === 3),
  4: SORTED_HOLES.filter((h) => h.homeCorner === 4),
  5: SORTED_HOLES.filter((h) => h.homeCorner === 5),
};

export const CENTER_HOLES: readonly Hole[] = SORTED_HOLES.filter((h) => h.homeCorner === null);

export const INNER_RUNE_HOLES: readonly Hole[] = CENTER_HOLES.filter(
  (h) => hexDistance({ q: h.q, r: h.r }, { q: 0, r: 0 }) <= 3,
);

// Board edge segments for subtle visual grid connecting adjacent holes
export const BOARD_EDGES: ReadonlyArray<[Hole, Hole]> = (() => {
  const edges: Array<[Hole, Hole]> = [];
  for (const h of SORTED_HOLES) {
    for (const d of HEX_DIRECTIONS) {
      // Only push forward half-directions to avoid duplicate segments
      if (d.q > 0 || (d.q === 0 && d.r > 0)) {
        const neighbor = HOLE_BY_KEY.get(coordKey(h.q + d.q, h.r + d.r));
        if (neighbor) edges.push([h, neighbor]);
      }
    }
  }
  return edges;
})();

export function createInitialBoardState(activeCorners: CornerId[]): string {
  const set = new Set<number>(activeCorners);
  let chars = '';
  for (const hole of SORTED_HOLES) {
    if (hole.homeCorner !== null && set.has(hole.homeCorner)) {
      chars += String(hole.homeCorner);
    } else {
      chars += EMPTY_CHAR;
    }
  }
  return chars;
}

export function isValidBoardState(boardState: string | null | undefined): boardState is string {
  return typeof boardState === 'string' && boardState.length === BOARD_SIZE;
}

export function getCellOwner(boardState: string, key: string): CornerId | null {
  const idx = HOLE_INDEX_BY_KEY.get(key);
  if (idx === undefined) return null;
  const ch = boardState[idx];
  if (ch >= '0' && ch <= '5') return Number(ch) as CornerId;
  return null;
}

export function getCellOwnerByIndex(boardState: string, index: number): CornerId | null {
  const ch = boardState[index];
  if (ch >= '0' && ch <= '5') return Number(ch) as CornerId;
  return null;
}

export function setCellOwner(boardState: string, index: number, owner: CornerId | null): string {
  const ch = owner === null ? EMPTY_CHAR : String(owner);
  return boardState.slice(0, index) + ch + boardState.slice(index + 1);
}

export function movePieceOnBoard(boardState: string, fromIndex: number, toIndex: number): string {
  const piece = boardState[fromIndex];
  let next = setCellOwner(boardState, fromIndex, null);
  next = next.slice(0, toIndex) + piece + next.slice(toIndex + 1);
  return next;
}

export function distanceToGoal(cornerId: CornerId, key: string): number {
  const goalTip = CORNER_COLORS[getOppositeCorner(cornerId)].tip;
  const coord = parseCoordKey(key);
  return hexDistance(coord, goalTip);
}

export function getPiecesInGoalCount(boardState: string, cornerId: CornerId): number {
  const goalCorner = getOppositeCorner(cornerId);
  const goalHoles = CORNER_HOLES[goalCorner];
  const ch = String(cornerId);
  let count = 0;
  for (const h of goalHoles) {
    if (boardState[h.index] === ch) count++;
  }
  return count;
}

export function getProgressPercent(boardState: string, cornerId: CornerId): number {
  const goalCorner = getOppositeCorner(cornerId);
  const goalSet = new Set(CORNER_HOLES[goalCorner].map((h) => h.key));
  let inGoal = 0;
  let totalDist = 0;
  const maxDistSum = 124; // approximate sum of distances from home triangle to opposite tip
  const goalTip = CORNER_COLORS[goalCorner].tip;

  for (const hole of SORTED_HOLES) {
    if (boardState[hole.index] === String(cornerId)) {
      if (goalSet.has(hole.key)) inGoal++;
      totalDist += hexDistance({ q: hole.q, r: hole.r }, goalTip);
    }
  }
  if (inGoal === 10) return 100;
  const pct = Math.round(((maxDistSum - totalDist) / (maxDistSum - 19)) * 100);
  return Math.max(0, Math.min(99, pct));
}
