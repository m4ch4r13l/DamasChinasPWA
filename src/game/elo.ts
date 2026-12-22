import type { EloSettlementResult, GameMode, OnlineRoom, RoomPlayer } from '../types/game';
import { DEFAULT_ELO, MIN_ELO } from './constants';

export interface EloPlayerInput {
  uid: string;
  elo: number;
  games: number;
  isWinner: boolean;
  resignedOrTimedOut: boolean;
}

export interface EloDeltaOutcome {
  uid: string;
  beforeElo: number;
  afterElo: number;
  delta: number;
  kFactor: number;
  protectedByEarlyAbandon: boolean;
  isWinner: boolean;
}

export function getModeEloGroup(gameMode: GameMode): 'classic' | 'arcane' {
  return gameMode === 'arcane' ? 'arcane' : 'classic';
}

export function getKFactor(elo: number, games: number): number {
  if (games < 10) return 40;
  if (elo > 1600) return 16;
  return 24;
}

export function isEligibleForElo(room: OnlineRoom): boolean {
  if (!room.isPublic) return false;
  if (room.status !== 'finished') return false;
  if (room.forcedEnd) return false;
  if (!room.winnerUid) return false;
  const humans = room.players.filter((p) => !p.isBot && !p.uid.startsWith('cpu_'));
  return humans.length >= 2;
}

export function isEarlyAbandonMatch(moveCount: number, totalPlayers: number): boolean {
  if (totalPlayers <= 0) return true;
  return Math.floor(moveCount / totalPlayers) < 2;
}

/**
 * Exact pairwise EloCalculator matching native Android rules:
 * - Separate ladders: classic (classic + blitz) and arcane
 * - Base 1000, floor 100
 * - K = 40 (<10 games), K = 16 (elo > 1600), K = 24 otherwise
 * - Pairwise (N = 2..6): E_ij = 1 / (1 + 10^((R_j - R_i)/400))
 * - delta_i = round((K / (N - 1)) * sum(S_ij - E_ij))
 * - Early abandon protection: if floor(moveCount / totalPlayers) < 2,
 *   non-abandoning players cannot lose Elo (delta < 0 -> 0).
 */
export function calculatePairwiseElo(
  players: EloPlayerInput[],
  moveCount: number,
  totalPlayers: number,
): EloDeltaOutcome[] {
  const n = players.length;
  if (n < 2) return [];

  const earlyAbandon = isEarlyAbandonMatch(moveCount, totalPlayers);

  return players.map((pi) => {
    const k = getKFactor(pi.elo, pi.games);
    let sum = 0;

    for (const pj of players) {
      if (pi.uid === pj.uid) continue;
      const expected = 1 / (1 + Math.pow(10, (pj.elo - pi.elo) / 400));

      let actual: number;
      if (pi.isWinner && !pj.isWinner) actual = 1;
      else if (!pi.isWinner && pj.isWinner) actual = 0;
      else if (pi.resignedOrTimedOut && !pj.resignedOrTimedOut) actual = 0;
      else if (!pi.resignedOrTimedOut && pj.resignedOrTimedOut) actual = 1;
      else actual = 0.5;

      sum += actual - expected;
    }

    let delta = Math.round((k / (n - 1)) * sum);
    let protectedByEarlyAbandon = false;

    if (earlyAbandon && !pi.resignedOrTimedOut && delta < 0) {
      delta = 0;
      protectedByEarlyAbandon = true;
    }

    const afterElo = Math.max(MIN_ELO, pi.elo + delta);
    const appliedDelta = afterElo - pi.elo;

    return {
      uid: pi.uid,
      beforeElo: pi.elo,
      afterElo,
      delta: appliedDelta,
      kFactor: k,
      protectedByEarlyAbandon,
      isWinner: pi.isWinner,
    };
  });
}

export function previewRoomElo(room: OnlineRoom, targetUid: string): EloSettlementResult | null {
  if (!isEligibleForElo(room)) return null;
  const humans: RoomPlayer[] = room.players.filter((p) => !p.isBot && !p.uid.startsWith('cpu_'));
  if (humans.length < 2) return null;

  const inputs: EloPlayerInput[] = humans.map((p) => ({
    uid: p.uid,
    elo: typeof p.elo === 'number' ? p.elo : DEFAULT_ELO,
    games: typeof p.eloGames === 'number' ? p.eloGames : 0,
    isWinner: p.uid === room.winnerUid,
    resignedOrTimedOut: Boolean(p.resigned || p.timedOut),
  }));

  const outcomes = calculatePairwiseElo(inputs, room.moveCount, room.players.length);
  const mine = outcomes.find((o) => o.uid === targetUid);
  const myPlayer = humans.find((p) => p.uid === targetUid);
  if (!mine || !myPlayer) return null;

  const beforeGames = typeof myPlayer.eloGames === 'number' ? myPlayer.eloGames : 0;

  return {
    uid: targetUid,
    modeGroup: getModeEloGroup(room.gameMode),
    beforeElo: mine.beforeElo,
    afterElo: mine.afterElo,
    delta: mine.delta,
    beforeGames,
    afterGames: beforeGames + 1,
    protectedByEarlyAbandon: mine.protectedByEarlyAbandon,
    isWinner: mine.isWinner,
    roomCode: room.roomCode,
  };
}
