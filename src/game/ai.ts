import type { ArcaneState, BlitzState, CornerId, CpuDifficulty } from '../types/game';
import {
  HOLE_BY_KEY,
  SORTED_HOLES,
  distanceToGoal,
  getOppositeCorner,
  movePieceOnBoard,
} from './board';
import { CORNER_HOLES } from './board';
import { getAllLegalMovesForCorner, hasWon, type ValidMoveOption } from './rules';

export interface CpuDecision {
  fromKey: string;
  move: ValidMoveOption;
}

function evaluateMove(
  boardState: string,
  cornerId: CornerId,
  fromKey: string,
  move: ValidMoveOption,
  arcaneState: ArcaneState | null | undefined,
  difficulty: CpuDifficulty,
): number {
  const fromHole = HOLE_BY_KEY.get(fromKey)!;
  const fromDist = distanceToGoal(cornerId, fromKey);
  const toDist = distanceToGoal(cornerId, move.toKey);
  const progressDelta = fromDist - toDist;

  // Immediate win is always highest priority
  const simulated = movePieceOnBoard(boardState, fromHole.index, move.toIndex);
  if (hasWon(simulated, cornerId)) {
    return 100000;
  }

  const goalCorner = getOppositeCorner(cornerId);
  const goalSet = new Set(CORNER_HOLES[goalCorner].map((h) => h.key));
  const wasInGoal = goalSet.has(fromKey);
  const nowInGoal = goalSet.has(move.toKey);

  let score = progressDelta * 12;

  // Favor moving into goal holes & discourage leaving goal holes
  if (!wasInGoal && nowInGoal) score += 26;
  if (wasInGoal && !nowInGoal) score -= 24;

  // Reward advancing trailing pieces (keep formation tight)
  if (fromDist > 10) score += 2.2;
  if (fromDist > 13) score += 3.5;

  // Small bonus for picking up arcane runes
  if (arcaneState && arcaneState.runes.some((r) => move.pathKeys.includes(r.coord))) {
    score += difficulty === 'hard' ? 14 : 9;
  }

  // Prefer staying near central axis for better jumping lanes
  const toHole = HOLE_BY_KEY.get(move.toKey)!;
  const centerOffset = Math.abs(toHole.q + toHole.r * 0.5);
  score -= centerOffset * 0.35;

  // Slight bonus for longer jumps when gaining ground
  if (move.isJump && progressDelta > 0) {
    score += (move.pathKeys.length - 1) * 1.6;
  }

  // Hard difficulty adds subtle 1-step positional lookahead (check if destination unlocks future forward jump)
  if (difficulty === 'hard') {
    let minNextDist = toDist;
    let totalPieceDist = 0;
    const ch = String(cornerId);
    for (const h of SORTED_HOLES) {
      if (simulated[h.index] === ch) {
        totalPieceDist += distanceToGoal(cornerId, h.key);
      }
    }
    score -= totalPieceDist * 0.08;
    // Reward filling deeper goal slots first
    if (nowInGoal) {
      score += (4 - toDist) * 4;
    }
    // Check next jumps available from toKey conceptually by checking closeness
    if (minNextDist <= 2) score += 5;
  }

  if (difficulty === 'easy') {
    score += (Math.random() - 0.5) * 18;
  } else if (difficulty === 'medium') {
    score += (Math.random() - 0.5) * 4.5;
  } else {
    score += (Math.random() - 0.5) * 0.6;
  }

  return score;
}

export function pickCpuMove(
  boardState: string,
  cornerId: CornerId,
  difficulty: CpuDifficulty,
  arcaneState?: ArcaneState | null,
  blitzState?: BlitzState | null,
): CpuDecision | null {
  const candidates = getAllLegalMovesForCorner(boardState, cornerId, arcaneState, blitzState);
  if (candidates.length === 0) return null;

  const scored = candidates.map((c) => ({
    fromKey: c.fromKey,
    move: c.move,
    score: evaluateMove(boardState, cornerId, c.fromKey, c.move, arcaneState, difficulty),
  }));

  scored.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    const topSlice = scored.slice(0, Math.min(5, scored.length));
    const chosen = topSlice[Math.floor(Math.random() * topSlice.length)];
    return { fromKey: chosen.fromKey, move: chosen.move };
  }

  return { fromKey: scored[0].fromKey, move: scored[0].move };
}
