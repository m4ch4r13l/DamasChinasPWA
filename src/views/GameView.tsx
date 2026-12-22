import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Flag,
  Globe,
  HelpCircle,
  Lock,
  MessageSquare,
  Palette,
  RotateCw,
  Send,
  Share2,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { BoardThemePreview } from '../components/BoardThemePreview';
import { PiecePreview } from '../components/PiecePreview';
import { StarBoard, getMoveAnimationDurationMs } from '../components/StarBoard';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { pickCpuMove } from '../game/ai';
import {
  createInitialBoardState,
  getCellOwner,
  getPiecesInGoalCount,
  getProgressPercent,
} from '../game/board';
import { BOARD_THEME_SPECS } from '../game/boardThemes';
import { PIECE_STYLE_SPECS } from '../game/pieceRenderer';
import {
  ARCANE_POWER_META,
  CORNER_COLORS,
  PRESENCE_GRACE_MS,
  getCornersForPlayerCount,
} from '../game/constants';
import {
  applyValidatedMove,
  countActivePlayers,
  createInitialArcaneState,
  createInitialBlitzState,
  findNextActiveCorner,
  getLegalMovesForPiece,
  spawnBlitzTimeoutStones,
  useArcanePower,
  type ValidMoveOption,
} from '../game/rules';
import {
  createOnlineRoom,
  resignOnlineRoom,
  sendRoomMessage,
  settleRoomEloForUser,
  submitOnlineMove,
  subscribeRoomMessages,
  terminateOnlineRoomAsHost,
  timeoutPlayerInBlitzRoom,
  updateOnlineArcaneState,
} from '../services/firebaseService';
import type {
  ArcanePowerType,
  ArcaneState,
  BlitzState,
  ChatMessage,
  CornerId,
  EloSettlementResult,
  GameMode,
  LastMoveInfo,
  LocalGameConfig,
  OnlineRoom,
  RoomPlayer,
  UserProfile,
} from '../types/game';
import {
  playErrorSound,
  playMoveSound,
  playRuneSound,
  playSelectSound,
  playVictorySound,
} from '../utils/audio';

export const LOCAL_MATCH_STORAGE_KEY = 'damas_arcanas_local_match_v1';

interface GameViewProps {
  profile: UserProfile;
  onlineRoom: OnlineRoom | null;
  localConfig: LocalGameConfig | null;
  initialLocalState?: LocalMatchState | null;
  onExit: () => void;
  onEnterNewOnlineRoom: (room: OnlineRoom) => void;
  onProfileDeltaApplied: (eloResult: EloSettlementResult) => void;
  onUpdateProfile?: (patch: Partial<UserProfile>) => void;
}

export interface LocalMatchState {
  gameMode: GameMode;
  players: RoomPlayer[];
  boardState: string;
  currentCornerId: CornerId;
  moveCount: number;
  lastMove: LastMoveInfo | null;
  status: 'playing' | 'finished';
  winnerCornerId: CornerId | null;
  winnerUid: string | null;
  endReason?: 'normal' | 'resign' | 'timeout' | 'terminated';
  arcaneState: ArcaneState | null;
  blitzState: BlitzState | null;
  turnTimer: number;
}

export interface SavedLocalMatch {
  config: LocalGameConfig;
  state: LocalMatchState;
}

export function loadSavedLocalMatch(): SavedLocalMatch | null {
  try {
    const raw = localStorage.getItem(LOCAL_MATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLocalMatch;
    if (!parsed?.config || !parsed?.state || parsed.state.status !== 'playing') return null;
    if (typeof parsed.state.boardState !== 'string' || parsed.state.boardState.length !== 121) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalMatch(config: LocalGameConfig, state: LocalMatchState): void {
  try {
    localStorage.setItem(LOCAL_MATCH_STORAGE_KEY, JSON.stringify({ config, state }));
  } catch {
    // ignore quota errors
  }
}

export function clearSavedLocalMatch(): void {
  try {
    localStorage.removeItem(LOCAL_MATCH_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function createLocalMatch(config: LocalGameConfig, profile: UserProfile): LocalMatchState {
  const corners = getCornersForPlayerCount(config.playerCount);
  const players: RoomPlayer[] = corners.map((cornerId, idx) => {
    const isHuman = idx < config.humanCount;
    if (isHuman && idx === 0) {
      return {
        uid: 'local_0',
        name: profile.displayName || 'Jugador 1',
        cornerId,
        avatarId: profile.avatarId,
        resigned: false,
        timedOut: false,
      };
    }
    if (isHuman) {
      return {
        uid: `local_${idx}`,
        name: config.playerNames?.[idx] ?? `Jugador ${idx + 1}`,
        cornerId,
        avatarId: 'star',
        resigned: false,
        timedOut: false,
      };
    }
    return {
      uid: `cpu_${idx}`,
      name: `CPU ${idx}`,
      cornerId,
      isBot: true,
      resigned: false,
      timedOut: false,
    };
  });

  const boardState = createInitialBoardState(corners);
  return {
    gameMode: config.gameMode,
    players,
    boardState,
    currentCornerId: corners[0],
    moveCount: 0,
    lastMove: null,
    status: 'playing',
    winnerCornerId: null,
    winnerUid: null,
    arcaneState: config.gameMode === 'arcane' ? createInitialArcaneState(corners, boardState) : null,
    blitzState:
      config.gameMode === 'blitz'
        ? createInitialBlitzState(corners, config.blitzSeconds)
        : null,
    turnTimer: config.gameMode === 'blitz' ? 0 : config.turnTimer,
  };
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

export const GameView: React.FC<GameViewProps> = ({
  profile,
  onlineRoom,
  localConfig,
  initialLocalState = null,
  onExit,
  onEnterNewOnlineRoom,
  onProfileDeltaApplied,
  onUpdateProfile,
}) => {
  const isOnline = Boolean(onlineRoom);
  const [localState, setLocalState] = useState<LocalMatchState | null>(() => {
    if (initialLocalState && localConfig) return initialLocalState;
    return localConfig ? createLocalMatch(localConfig, profile) : null;
  });

  // Persist active local match so reloading the page resumes the exact game
  useEffect(() => {
    if (isOnline || !localConfig || !localState) return;
    if (localState.status === 'playing') {
      saveLocalMatch(localConfig, localState);
    } else {
      clearSavedLocalMatch();
    }
  }, [isOnline, localConfig, localState]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [activePowerTargeting, setActivePowerTargeting] = useState<ArcanePowerType | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [showStyleModal, setShowStyleModal] = useState(false);
  const [styleTab, setStyleTab] = useState<'board' | 'piece'>('board');
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [confirmResign, setConfirmResign] = useState(false);
  const [eloResult, setEloResult] = useState<EloSettlementResult | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const settledRef = useRef(false);
  const victorySoundRef = useRef(false);
  const botSubmittingRef = useRef<string>('');
  const timeoutFiredRef = useRef<string>('');

  const soundOpts = useMemo(
    () => ({
      enabled: profile.soundEnabled,
      volumePercent: profile.soundVolumePercent,
      vibrationEnabled: profile.vibrationEnabled,
    }),
    [profile.soundEnabled, profile.soundVolumePercent, profile.vibrationEnabled],
  );

  // Unified snapshot across online & local
  const gameMode: GameMode = onlineRoom?.gameMode ?? localState?.gameMode ?? 'classic';
  const players = useMemo(
    () => onlineRoom?.players ?? localState?.players ?? [],
    [onlineRoom, localState],
  );
  const boardState = onlineRoom?.boardState ?? localState?.boardState ?? '';
  const currentCornerId: CornerId =
    onlineRoom?.currentCornerId ?? localState?.currentCornerId ?? 0;
  const moveCount = onlineRoom?.moveCount ?? localState?.moveCount ?? 0;
  const lastMove = onlineRoom?.lastMove ?? localState?.lastMove ?? null;
  const status = onlineRoom?.status ?? localState?.status ?? 'playing';
  const winnerCornerId = onlineRoom?.winnerCornerId ?? localState?.winnerCornerId ?? null;
  const winnerUid = onlineRoom?.winnerUid ?? localState?.winnerUid ?? null;
  const arcaneState = onlineRoom?.arcaneState ?? localState?.arcaneState ?? null;
  const blitzState = onlineRoom?.blitzState ?? localState?.blitzState ?? null;

  const activeCorners = useMemo(() => players.map((p) => p.cornerId), [players]);
  const currentPlayer = useMemo(
    () => players.find((p) => p.cornerId === currentCornerId) ?? null,
    [players, currentCornerId],
  );

  // Viewer corner orientation
  const myOnlinePlayer = onlineRoom?.players.find((p) => p.uid === profile.uid) ?? null;
  const defaultViewerCorner: CornerId = isOnline
    ? (myOnlinePlayer?.cornerId ?? 0)
    : localConfig?.mode === 'local'
      ? currentCornerId
      : (localState?.players[0]?.cornerId ?? 0);

  const [manualRotateCorner, setManualRotateCorner] = useState<CornerId | null>(null);
  const viewerCornerId: CornerId = manualRotateCorner ?? defaultViewerCorner;

  const isCurrentTurnBot = Boolean(
    currentPlayer?.isBot || currentPlayer?.uid.startsWith('cpu_'),
  );
  const canHumanAct =
    status === 'playing' &&
    !isCurrentTurnBot &&
    (isOnline ? currentPlayer?.uid === profile.uid : true);

  // The corner owned by this viewer (null for online spectators)
  const viewerPlayerCornerId: CornerId | null = isOnline
    ? (myOnlinePlayer?.cornerId ?? null)
    : localConfig?.mode === 'local'
      ? currentCornerId
      : (localState?.players[0]?.cornerId ?? null);

  const canPreviewPieces =
    status === 'playing' && !canHumanAct && viewerPlayerCornerId !== null;
  const isPreviewSelection = canPreviewPieces && selectedKey !== null;

  const turnStartMsRef = useRef<number>(Date.now());
  const lastMoveAnimEndMsRef = useRef<number>(0);
  const animInitRef = useRef<boolean>(false);

  useEffect(() => {
    if (!animInitRef.current) {
      animInitRef.current = true;
      return;
    }
    if (profile.animationsEnabled && lastMove?.path && lastMove.path.length >= 2) {
      const dur = getMoveAnimationDurationMs(lastMove.path.length, profile.animationSpeed);
      lastMoveAnimEndMsRef.current = Math.max(lastMoveAnimEndMsRef.current, Date.now()) + dur;
    }
  }, [moveCount, lastMove, profile.animationsEnabled, profile.animationSpeed]);

  useEffect(() => {
    turnStartMsRef.current = Date.now();
    setActivePowerTargeting(null);
  }, [currentCornerId, moveCount]);

  useEffect(() => {
    if (status !== 'playing' || localConfig?.mode === 'local') {
      setSelectedKey(null);
      return;
    }

    // Keep the player's pre-selected piece across turns if it still belongs to them
    setSelectedKey((prev) => {
      if (!prev || viewerPlayerCornerId === null) return null;
      return getCellOwner(boardState, prev) === viewerPlayerCornerId ? prev : null;
    });
  }, [currentCornerId, moveCount, status, localConfig?.mode, viewerPlayerCornerId, boardState]);

  // Brief toast helper
  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  // Subscribe online room chat
  const isOnlineMember = Boolean(onlineRoom && onlineRoom.memberUids.includes(profile.uid));
  useEffect(() => {
    if (!onlineRoom || !isOnlineMember) return;
    const unsub = subscribeRoomMessages(onlineRoom.roomCode, setChatMessages, (err) => {
      if (err.code === 'permission-denied') {
        setChatMessages([]);
      }
    });
    return () => unsub();
  }, [onlineRoom?.roomCode, isOnlineMember]);

  // Live clock tick for Blitz mode
  useEffect(() => {
    if (gameMode !== 'blitz' || status !== 'playing') return;
    const id = window.setInterval(() => setClockNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [gameMode, status]);

  // Handle Blitz timeout
  useEffect(() => {
    if (gameMode !== 'blitz' || status !== 'playing' || !blitzState || !currentPlayer) return;
    const baseMs = blitzState.clocksMs[String(currentCornerId)] ?? blitzState.perPlayerSeconds * 1000;
    const elapsed = Math.max(0, clockNow - (blitzState.turnStartedAtMs || turnStartMsRef.current));
    const leftMs = baseMs - elapsed;
    if (leftMs > 0) return;

    const sig = `${moveCount}:${currentCornerId}`;
    if (timeoutFiredRef.current === sig) return;
    timeoutFiredRef.current = sig;

    if (isOnline && onlineRoom) {
      if (onlineRoom.hostUid === profile.uid || currentPlayer.uid === profile.uid) {
        timeoutPlayerInBlitzRoom(onlineRoom.roomCode, currentCornerId, moveCount).catch(() => {});
      }
    } else if (localState) {
      setLocalState((prev) => {
        if (!prev || prev.status !== 'playing') return prev;
        const nextPlayers = prev.players.map((p) =>
          p.cornerId === currentCornerId ? { ...p, timedOut: true } : p,
        );
        const remaining = countActivePlayers(nextPlayers);
        let nextBlitz = prev.blitzState
          ? {
              ...prev.blitzState,
              clocksMs: { ...prev.blitzState.clocksMs, [String(currentCornerId)]: 0 },
              turnStartedAtMs: Date.now(),
            }
          : null;
        if (prev.players.length >= 3 && nextBlitz) {
          nextBlitz = spawnBlitzTimeoutStones(prev.boardState, nextBlitz, 3);
        }
        if (remaining.length <= 1) {
          const winner = remaining[0] ?? null;
          return {
            ...prev,
            players: nextPlayers,
            blitzState: nextBlitz,
            status: 'finished',
            winnerCornerId: winner?.cornerId ?? null,
            winnerUid: winner?.uid ?? null,
          };
        }
        return {
          ...prev,
          players: nextPlayers,
          blitzState: nextBlitz,
          currentCornerId: findNextActiveCorner(nextPlayers, currentCornerId),
        };
      });
      showToast('Tiempo agotado');
    }
  }, [clockNow, gameMode, status, blitzState, currentCornerId, currentPlayer, moveCount, isOnline, onlineRoom, localState, profile.uid]);

  // Bot turn runner (local CPU or online room bot cpu_1..cpu_5)
  useEffect(() => {
    if (status !== 'playing' || !isCurrentTurnBot || !currentPlayer) return;

    // For online rooms, let the host or lowest active human submit the bot turn
    if (isOnline && onlineRoom) {
      const humanPlayers = onlineRoom.players.filter(
        (p) => !p.isBot && !p.uid.startsWith('cpu_') && !p.resigned && !p.timedOut,
      );
      const designated =
        humanPlayers.some((p) => p.uid === onlineRoom.hostUid)
          ? onlineRoom.hostUid
          : humanPlayers[0]?.uid;
      if (designated !== profile.uid) return;
    }

    const sig = `${onlineRoom?.roomCode ?? 'local'}:${moveCount}:${currentCornerId}`;
    if (botSubmittingRef.current === sig) return;

    const remainingAnimMs = Math.max(0, lastMoveAnimEndMsRef.current - Date.now());
    const cpuDelayMs = Math.max(620, remainingAnimMs + 220);

    const timer = window.setTimeout(() => {
      const difficulty = localConfig?.cpuDifficulty ?? profile.cpuDifficulty ?? 'medium';
      const decision = pickCpuMove(boardState, currentCornerId, difficulty, arcaneState, blitzState);
      if (!decision) return;

      botSubmittingRef.current = sig;
      const elapsed = Math.max(0, Date.now() - turnStartMsRef.current);

      if (isOnline && onlineRoom) {
        submitOnlineMove({
          roomCode: onlineRoom.roomCode,
          actorUid: profile.uid,
          fromKey: decision.fromKey,
          move: decision.move,
          expectedMoveCount: moveCount,
          elapsedMs: elapsed,
        }).catch(() => {});
      } else if (localState) {
        const applied = applyValidatedMove({
          boardState: localState.boardState,
          players: localState.players,
          gameMode: localState.gameMode,
          currentCornerId: localState.currentCornerId,
          moveCount: localState.moveCount,
          fromKey: decision.fromKey,
          move: decision.move,
          arcaneState: localState.arcaneState,
          blitzState: localState.blitzState,
          elapsedMs: elapsed,
        });
        playMoveSound(soundOpts, decision.move.isJump, decision.move.pathKeys.length - 1);
        setLocalState({
          ...localState,
          boardState: applied.boardState,
          currentCornerId: applied.currentCornerId,
          moveCount: applied.moveCount,
          lastMove: applied.lastMove,
          arcaneState: applied.arcaneState,
          blitzState: applied.blitzState,
          status: applied.status,
          winnerCornerId: applied.winnerCornerId,
          winnerUid: applied.winnerUid,
        });
      }
    }, cpuDelayMs);

    return () => window.clearTimeout(timer);
  }, [
    status,
    isCurrentTurnBot,
    currentPlayer,
    isOnline,
    onlineRoom,
    profile.uid,
    profile.cpuDifficulty,
    moveCount,
    currentCornerId,
    boardState,
    arcaneState,
    blitzState,
    localConfig,
    localState,
    soundOpts,
  ]);

  // Victory sound + Elo settlement (online idempotent transaction)
  useEffect(() => {
    if (status !== 'finished') {
      victorySoundRef.current = false;
      settledRef.current = false;
      return;
    }
    const isTerminatedRoom = onlineRoom?.endReason === 'terminated';
    const isLocalResignEnd = !isOnline && localState?.endReason === 'resign';
    if (!victorySoundRef.current && !isTerminatedRoom && !isLocalResignEnd) {
      victorySoundRef.current = true;
      playVictorySound(soundOpts);
    }
    if (isOnline && onlineRoom && !isTerminatedRoom && !settledRef.current) {
      settledRef.current = true;
      settleRoomEloForUser(onlineRoom, profile.uid)
        .then((res) => {
          if (res) {
            setEloResult(res);
            onProfileDeltaApplied(res);
          }
        })
        .catch(() => {});
    }
  }, [status, isOnline, onlineRoom, localState?.endReason, profile.uid, soundOpts, onProfileDeltaApplied]);

  // Legal moves map for selected piece (supports off-turn strategy preview for your own pieces)
  const activeSelectionCorner: CornerId | null = canHumanAct
    ? currentCornerId
    : canPreviewPieces
      ? viewerPlayerCornerId
      : null;

  const legalMoves = useMemo<Map<string, ValidMoveOption>>(() => {
    if (!selectedKey || activeSelectionCorner === null || activePowerTargeting) return new Map();
    return getLegalMovesForPiece(boardState, selectedKey, activeSelectionCorner, arcaneState, blitzState);
  }, [selectedKey, activeSelectionCorner, activePowerTargeting, boardState, arcaneState, blitzState]);

  const executeMove = async (fromKey: string, move: ValidMoveOption) => {
    const elapsed = Math.max(0, Date.now() - turnStartMsRef.current);
    setSelectedKey(null);
    playMoveSound(soundOpts, move.isJump, move.pathKeys.length - 1);

    if (isOnline && onlineRoom) {
      try {
        await submitOnlineMove({
          roomCode: onlineRoom.roomCode,
          actorUid: profile.uid,
          fromKey,
          move,
          expectedMoveCount: moveCount,
          elapsedMs: elapsed,
        });
      } catch {
        playErrorSound(soundOpts);
        showToast('No se pudo enviar el movimiento.');
      }
      return;
    }

    if (localState) {
      const applied = applyValidatedMove({
        boardState: localState.boardState,
        players: localState.players,
        gameMode: localState.gameMode,
        currentCornerId: localState.currentCornerId,
        moveCount: localState.moveCount,
        fromKey,
        move,
        arcaneState: localState.arcaneState,
        blitzState: localState.blitzState,
        elapsedMs: elapsed,
      });

      if (applied.pickedRune) {
        playRuneSound(soundOpts);
        showToast(`Runa obtenida: ${ARCANE_POWER_META[applied.pickedRune].name}`);
      } else if (applied.blitzBonusSeconds > 0) {
        showToast(`+${applied.blitzBonusSeconds}s Blitz`);
      } else if (applied.extraTurn) {
        showToast('Doble paso: juega otra vez');
      }

      setLocalState({
        ...localState,
        boardState: applied.boardState,
        currentCornerId: applied.currentCornerId,
        moveCount: applied.moveCount,
        lastMove: applied.lastMove,
        arcaneState: applied.arcaneState,
        blitzState: applied.blitzState,
        status: applied.status,
        winnerCornerId: applied.winnerCornerId,
        winnerUid: applied.winnerUid,
      });
    }
  };

  const handleCastPower = async (powerType: ArcanePowerType, targetKey?: string) => {
    if (!arcaneState || !canHumanAct) return;
    const res = useArcanePower(arcaneState, boardState, players, currentCornerId, powerType, targetKey);
    if (!res.ok) {
      playErrorSound(soundOpts);
      showToast(res.error ?? 'Objetivo no válido.');
      return;
    }
    playRuneSound(soundOpts);
    setActivePowerTargeting(null);
    showToast(`${ARCANE_POWER_META[powerType].name} activado`);

    if (isOnline && onlineRoom) {
      await updateOnlineArcaneState(onlineRoom.roomCode, res.nextState);
    } else if (localState) {
      setLocalState({ ...localState, arcaneState: res.nextState });
    }
  };

  const handleHoleClick = (key: string) => {
    if (status !== 'playing') return;

    // Off-turn strategy preview: inspect your own pieces without committing moves
    if (!canHumanAct) {
      if (viewerPlayerCornerId === null) return;
      const owner = getCellOwner(boardState, key);
      if (owner === viewerPlayerCornerId) {
        setSelectedKey((prev) => (prev === key ? null : key));
        playSelectSound(soundOpts);
      } else if (selectedKey && legalMoves.has(key)) {
        showToast('Espera tu turno para mover');
      } else if (selectedKey) {
        setSelectedKey(null);
      }
      return;
    }

    if (activePowerTargeting) {
      handleCastPower(activePowerTargeting, key);
      return;
    }

    // If clicking a legal move destination
    if (selectedKey && legalMoves.has(key)) {
      executeMove(selectedKey, legalMoves.get(key)!);
      return;
    }

    // Otherwise check if selecting own piece
    const moveTargets = getLegalMovesForPiece(boardState, key, currentCornerId, arcaneState, blitzState);
    if (moveTargets.size > 0 || selectedKey === key) {
      setSelectedKey(selectedKey === key ? null : key);
      playSelectSound(soundOpts);
    } else if (selectedKey) {
      setSelectedKey(null);
    }
  };

  const handlePowerButtonClick = (power: ArcanePowerType) => {
    if (!canHumanAct) return;
    const meta = ARCANE_POWER_META[power];
    if (meta.targetType === 'self') {
      handleCastPower(power);
    } else {
      setSelectedKey(null);
      setActivePowerTargeting((cur) => (cur === power ? null : power));
    }
  };

  const isOnlineHost = Boolean(isOnline && onlineRoom && onlineRoom.hostUid === profile.uid);
  const activePlayerCount = countActivePlayers(players).length;

  const handleResign = async () => {
    setConfirmResign(false);
    if (isOnline && onlineRoom) {
      await resignOnlineRoom(onlineRoom.roomCode, profile.uid);
      onExit();
    } else if (localState) {
      // Surrendering in a local match always ends the entire match immediately
      clearSavedLocalMatch();
      const nextPlayers = localState.players.map((p) =>
        p.cornerId === currentCornerId ? { ...p, resigned: true } : p,
      );
      const remaining = countActivePlayers(nextPlayers);
      const winner = remaining.length === 1 ? remaining[0] : null;
      setLocalState({
        ...localState,
        players: nextPlayers,
        status: 'finished',
        endReason: 'resign',
        winnerCornerId: winner?.cornerId ?? null,
        winnerUid: winner?.uid ?? null,
      });
    }
  };

  const handleTerminateAsHost = async () => {
    setConfirmResign(false);
    if (!isOnline || !onlineRoom) return;
    try {
      await terminateOnlineRoomAsHost(onlineRoom.roomCode, profile.uid, profile.displayName);
    } catch {
      showToast('No se pudo finalizar la sala.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onlineRoom || !chatText.trim()) return;
    const text = chatText;
    setChatText('');
    await sendRoomMessage({
      roomCode: onlineRoom.roomCode,
      senderUid: profile.uid,
      senderName: profile.displayName,
      senderCornerId: myOnlinePlayer?.cornerId ?? 0,
      senderAvatarId: profile.avatarId,
      text,
    });
  };

  const handleRematch = async () => {
    setEloResult(null);
    settledRef.current = false;
    victorySoundRef.current = false;
    if (!isOnline && localConfig) {
      setLocalState(createLocalMatch(localConfig, profile));
      return;
    }
    if (onlineRoom) {
      const newRoom = await createOnlineRoom({
        hostProfile: profile,
        isPublic: onlineRoom.isPublic,
        gameMode: onlineRoom.gameMode,
        maxPlayers: onlineRoom.maxPlayers,
        turnTimer: onlineRoom.gameMode === 'blitz' ? 0 : (onlineRoom.turnTimer === 60 ? 60 : 0),
        blitzSeconds: onlineRoom.blitzSeconds ?? 20,
      });
      onEnterNewOnlineRoom(newRoom);
    }
  };

  const handleCreateNewRoom = async () => {
    if (!onlineRoom) return;
    const newRoom = await createOnlineRoom({
      hostProfile: profile,
      isPublic: true,
      gameMode: onlineRoom.gameMode,
      maxPlayers: onlineRoom.maxPlayers,
      turnTimer: 0,
      blitzSeconds: onlineRoom.blitzSeconds ?? 20,
    });
    onEnterNewOnlineRoom(newRoom);
  };

  const myInventory = arcaneState?.inventories[String(currentCornerId)] ?? [];
  const winnerPlayer =
    winnerCornerId !== null ? players.find((p) => p.cornerId === winnerCornerId) : null;

  const rotateView = () => {
    const idx = activeCorners.indexOf(viewerCornerId);
    const next = activeCorners[(idx + 1) % activeCorners.length];
    setManualRotateCorner(next);
  };

  const handleShareRoom = async () => {
    if (!onlineRoom) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/sala/${onlineRoom.roomCode}`;
    const text = `Únete a mi sala de Damas Arcanas (${onlineRoom.roomCode}): ${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Damas Arcanas', text, url: shareUrl });
        return;
      }
    } catch {
      // fall back to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(`Enlace copiado · Sala ${onlineRoom.roomCode}`);
    } catch {
      showToast(`Sala: ${onlineRoom.roomCode}`);
    }
  };

  const isPlayerOnlineNow = (p: RoomPlayer): boolean => {
    const isBot = Boolean(p.isBot || p.uid.startsWith('cpu_'));
    if (!isOnline || isBot) return !isBot;
    const presence = onlineRoom?.presence?.[p.uid];
    const seenMs =
      typeof presence?.seenAt === 'number'
        ? presence.seenAt
        : presence?.seenAt?.toMillis?.() ?? 0;
    return Boolean(presence?.active && Date.now() - seenMs <= PRESENCE_GRACE_MS);
  };

  const currentPlayerIsOnline = currentPlayer ? isPlayerOnlineNow(currentPlayer) : false;
  const currentPlayerIsBot = Boolean(
    currentPlayer?.isBot || currentPlayer?.uid.startsWith('cpu_'),
  );
  const isMyTurnNow = status === 'playing' && canHumanAct && (!isOnline || currentPlayer?.uid === profile.uid);
  const iHaveResigned = Boolean(myOnlinePlayer?.resigned);
  const isSpectating = Boolean(isOnline && (!myOnlinePlayer || iHaveResigned));

  const playerGridColsClass = players.length >= 5 ? 'grid-cols-3' : 'grid-cols-2';

  const renderCompactPlayersGrid = () => (
    <div className={`grid ${playerGridColsClass} gap-1.5 sm:gap-2`}>
      {players.map((p) => {
        const col = CORNER_COLORS[p.cornerId];
        const isTurn = status === 'playing' && p.cornerId === currentCornerId;
        const isMe = isOnline ? p.uid === profile.uid : p.uid === 'local_0';
        const isBot = Boolean(p.isBot || p.uid.startsWith('cpu_'));
        const isOut = Boolean(p.resigned || p.timedOut);
        const inGoal = getPiecesInGoalCount(boardState, p.cornerId);
        const progress = getProgressPercent(boardState, p.cornerId);
        const pct = inGoal > 0 ? Math.max(10, Math.round((inGoal / 10) * 100)) : Math.round(progress * 0.25);

        let clockMs: number | null = null;
        if (gameMode === 'blitz' && blitzState) {
          const base = blitzState.clocksMs[String(p.cornerId)] ?? blitzState.perPlayerSeconds * 1000;
          clockMs = isTurn
            ? Math.max(0, base - Math.max(0, clockNow - (blitzState.turnStartedAtMs || turnStartMsRef.current)))
            : base;
        }

        return (
          <div
            key={p.uid}
            className={`relative rounded-xl border px-2 py-1.5 transition-colors min-w-0 ${
              isTurn
                ? 'border-accent bg-deep'
                : isOut
                  ? 'border-danger/35 bg-surface/65'
                  : 'border-line bg-surface'
            }`}
            style={isTurn ? { boxShadow: `0 0 0 1px ${col.primary}44 inset` } : undefined}
          >
            {isTurn && (
              <span
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: col.primary }}
              />
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 bg-elevated ${
                  isOut ? 'opacity-50' : ''
                }`}
                style={{ borderColor: col.primary }}
              >
                {isBot ? (
                  <Bot size={11} style={{ color: col.primary }} />
                ) : (
                  <AvatarIcon avatarId={p.avatarId ?? 'moon'} size={10} className="text-ink" />
                )}
              </span>
              <span
                className={`text-[11px] font-semibold leading-tight truncate pr-2 ${
                  isOut ? 'text-muted line-through' : 'text-ink'
                }`}
                title={p.name}
              >
                {p.name}
                {isMe ? ' (Tú)' : ''}
              </span>
            </div>

            {isOut ? (
              <div className="mt-1 flex items-center gap-1 text-[10px] font-medium text-danger-ink">
                <Flag size={9} />
                <span className="truncate">{p.resigned ? 'Retirado' : 'Sin tiempo'}</span>
              </div>
            ) : (
              <div className="mt-1.5 flex items-center gap-1.5">
                <div className="h-1 flex-1 rounded-full bg-line-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: col.primary }}
                  />
                </div>
                {clockMs !== null ? (
                  <span
                    className={`font-mono-num text-[10px] font-bold shrink-0 ${
                      clockMs <= 5000 ? 'text-danger' : 'text-muted'
                    }`}
                  >
                    {formatClock(clockMs)}
                  </span>
                ) : (
                  <span className="font-mono-num text-[10px] font-semibold text-muted shrink-0">
                    {inGoal}/10
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderActionBar = (includeChat: boolean) => (
    <div className="rounded-2xl border border-line bg-surface p-1 flex items-center justify-around gap-0.5 theme-shadow">
      <button
        type="button"
        onClick={() => setShowStyleModal(true)}
        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold text-ink hover:bg-elevated transition-colors cursor-pointer"
      >
        <Palette size={14} className="text-accent-bright shrink-0" />
        <span>Estilo</span>
      </button>
      {includeChat && isOnline && (
        <button
          type="button"
          onClick={() => setShowChat((v) => !v)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold text-ink hover:bg-elevated transition-colors cursor-pointer"
        >
          <MessageSquare size={14} className="text-muted shrink-0" />
          <span>Chat</span>
        </button>
      )}
      <button
        type="button"
        onClick={rotateView}
        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold text-ink hover:bg-elevated transition-colors cursor-pointer"
      >
        <RotateCw size={14} className="text-muted shrink-0" />
        <span>Rotar</span>
      </button>
      <button
        type="button"
        onClick={() => setShowRulesModal(true)}
        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold text-ink hover:bg-elevated transition-colors cursor-pointer"
      >
        <HelpCircle size={14} className="text-muted shrink-0" />
        <span>Reglas</span>
      </button>
    </div>
  );

  // Fixed-height bottom status/preview/toast card so the board NEVER shifts vertically
  const activeSphereColor = currentPlayer
    ? CORNER_COLORS[currentPlayer.cornerId].primary
    : '#7C3AED';
  const activeSphereGlow = currentPlayer
    ? CORNER_COLORS[currentPlayer.cornerId].glow
    : '#C4B5FD';

  const renderBottomTurnBar = () => {
    let headline = currentPlayer
      ? isMyTurnNow
        ? 'Tu turno'
        : `Esperando a ${currentPlayer.name}...`
      : 'Partida en curso';
    let subline = iHaveResigned
      ? 'Te rendiste · Observando la partida en curso'
      : isSpectating
        ? 'Observando la partida en curso'
        : isMyTurnNow
          ? 'Selecciona una ficha para mover'
          : 'Toca tus fichas para planear tu jugada';
    let dotColor = activeSphereColor;
    let dotGlow = activeSphereGlow;
    let rightAction: React.ReactNode = (
      <span className="shrink-0 rounded-full border border-line bg-elevated px-2.5 py-1 font-mono-num text-[11px] font-bold text-accent-bright">
        #{moveCount}
      </span>
    );
    let showOfflinePill = !isMyTurnNow && isOnline && !currentPlayerIsOnline;

    if (activePowerTargeting) {
      const meta = ARCANE_POWER_META[activePowerTargeting];
      headline = `Poder: ${meta.name}`;
      subline = meta.desc;
      dotColor = meta.color;
      dotGlow = meta.color;
      showOfflinePill = false;
      rightAction = (
        <button
          type="button"
          onClick={() => setActivePowerTargeting(null)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-muted hover:text-ink cursor-pointer"
          aria-label="Cancelar poder"
        >
          <X size={14} />
        </button>
      );
    } else if (statusToast) {
      headline = statusToast;
      subline = isMyTurnNow ? 'Es tu turno de mover' : currentPlayer ? `Turno de ${currentPlayer.name}` : 'Aviso';
      showOfflinePill = false;
    } else if (isPreviewSelection) {
      headline = `Vista previa · ${legalMoves.size} ${legalMoves.size === 1 ? 'movimiento' : 'movimientos'}`;
      subline = currentPlayer
        ? `Espera tu turno · Mueve ${currentPlayer.name}`
        : 'Espera tu turno para mover';
      showOfflinePill = false;
      rightAction = (
        <button
          type="button"
          onClick={() => setSelectedKey(null)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-elevated text-muted hover:text-ink cursor-pointer"
          aria-label="Cerrar vista previa"
        >
          <X size={14} />
        </button>
      );
    }

    return (
      <div className="w-full max-w-[600px] min-h-[68px] rounded-2xl border border-line bg-surface px-3.5 py-2.5 flex items-center gap-3 theme-shadow">
        <span
          className="h-9 w-9 shrink-0 rounded-full border border-white/25"
          style={{
            background: `radial-gradient(circle at 32% 30%, ${dotGlow}, ${dotColor} 60%, #09070F)`,
            boxShadow: `0 0 14px ${dotColor}55`,
          }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-sm font-bold text-ink truncate">
              {headline}
            </span>
            {showOfflinePill && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-line bg-elevated px-2 py-0.5 text-[10px] font-medium text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-muted" />
                {currentPlayerIsBot ? 'CPU' : 'Offline'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted leading-snug truncate sm:whitespace-normal">
            {subline}
          </p>
        </div>
        {rightAction}
      </div>
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-app text-ink pt-safe pb-safe pl-safe pr-safe">
      {/* Top header matching native Android layout */}
      <header className="px-3 sm:px-5 lg:px-8 pt-2.5 pb-2 border-b border-line-subtle bg-nav backdrop-blur-md">
        <div className="mx-auto w-full max-w-7xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink hover:border-accent transition-colors cursor-pointer"
              aria-label="Salir"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 min-w-0">
              {onlineRoom ? (
                onlineRoom.isPublic ? (
                  <Globe size={13} className="text-secondary shrink-0" />
                ) : (
                  <Lock size={13} className="text-accent-bright shrink-0" />
                )
              ) : (
                <Sparkles size={13} className="text-accent-bright shrink-0" />
              )}
              <span className="font-display text-xs sm:text-sm font-bold text-ink truncate">
                {onlineRoom
                  ? `Sala ${onlineRoom.roomCode}`
                  : gameMode === 'classic'
                    ? 'Clásico'
                    : gameMode === 'blitz'
                      ? 'Relámpago'
                      : 'Arcano'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onlineRoom && (
              <button
                type="button"
                onClick={handleShareRoom}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-secondary hover:border-secondary transition-colors cursor-pointer"
                aria-label="Compartir sala"
                title="Compartir sala"
              >
                <Share2 size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmResign(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-danger/60 bg-danger-bg text-danger-ink hover:bg-danger/25 transition-colors cursor-pointer"
              aria-label="Rendirse"
              title="Rendirse"
            >
              <Flag size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main layout: mobile matches Android vertical flow; desktop places compact player grid + chat side-by-side */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-2.5 sm:px-5 lg:px-8 py-2.5 lg:py-4 flex flex-col lg:grid lg:grid-cols-12 gap-2.5 lg:gap-6 items-stretch">
        {/* Mobile-only top Action Strip + Compact Player Grid (exact Android order) */}
        <div className="lg:hidden space-y-2 shrink-0">
          {renderActionBar(true)}
          {renderCompactPlayersGrid()}
        </div>

        {/* Board column (fixed layout: preview/toast/status lives cleanly BELOW board so board NEVER jumps) */}
        <div className="flex-1 lg:col-span-7 xl:col-span-8 flex flex-col items-center justify-between lg:justify-center gap-2.5 min-w-0">
          <div className="w-full flex-1 flex items-center justify-center">
            <StarBoard
              boardState={boardState}
              activeCorners={activeCorners}
              viewerCornerId={viewerCornerId}
              currentCornerId={currentCornerId}
              moveCount={moveCount}
              selectedKey={selectedKey}
              legalMoves={legalMoves}
              lastMove={lastMove}
              arcaneState={arcaneState}
              blitzState={blitzState}
              boardTheme={profile.boardTheme}
              pieceStyle={profile.pieceStyle}
              animationsEnabled={profile.animationsEnabled}
              animationSpeed={profile.animationSpeed}
              activePowerTargeting={activePowerTargeting}
              onHoleClick={handleHoleClick}
              interactive={canHumanAct}
              canSelectPieces={canPreviewPieces}
              isPreviewSelection={isPreviewSelection}
            />
          </div>

          <div className="w-full flex flex-col items-center gap-2 shrink-0">
            {/* Arcane power inventory bar right below board */}
            {gameMode === 'arcane' && (
              <div className="w-full max-w-[600px] rounded-2xl border border-line bg-surface px-3.5 py-2 flex items-center justify-between gap-3 theme-shadow">
                <div className="flex items-center gap-1.5 text-xs text-muted shrink-0">
                  <Sparkles size={14} className="text-accent-bright" />
                  <span>Poderes</span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {myInventory.length === 0 ? (
                    <span className="text-[11px] text-muted">Recoge runas del centro</span>
                  ) : (
                    myInventory.map((power, i) => {
                      const meta = ARCANE_POWER_META[power];
                      const selected = activePowerTargeting === power;
                      return (
                        <button
                          key={`${power}-${i}`}
                          type="button"
                          disabled={!canHumanAct}
                          onClick={() => handlePowerButtonClick(power)}
                          className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors disabled:opacity-40 cursor-pointer"
                          style={{
                            borderColor: selected ? 'var(--text-primary)' : meta.color,
                            backgroundColor: selected ? 'var(--bg-deep)' : 'var(--bg-elevated)',
                          }}
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
                          <span>{meta.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Fixed bottom turn / preview / toast card */}
            {renderBottomTurnBar()}
          </div>
        </div>

        {/* Desktop side panel: Action Strip + compact player grid + chat right underneath */}
        <aside className="hidden lg:flex lg:col-span-5 xl:col-span-4 flex-col gap-3 lg:sticky lg:top-4 lg:h-[calc(100dvh-5.5rem)] min-h-0">
          {renderActionBar(false)}

          <section className="rounded-2xl border border-line bg-surface p-3 theme-shadow shrink-0">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-muted">
                Jugadores ({players.length})
              </h2>
              <span className="font-mono-num text-[11px] text-muted">Mov. {moveCount}</span>
            </div>
            {renderCompactPlayersGrid()}
          </section>

          {isOnline ? (
            <section className="flex-1 min-h-[240px] rounded-2xl border border-line bg-surface p-3.5 flex flex-col theme-shadow">
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-muted mb-2.5">
                Chat de partida
              </h2>
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-muted text-center py-8">Sin mensajes todavía.</p>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs ${
                        m.senderUid === profile.uid
                          ? 'border-accent/40 bg-deep ml-6'
                          : 'border-line-subtle bg-elevated mr-6'
                      }`}
                    >
                      <span className="font-semibold text-ink">{m.senderName}: </span>
                      <span className="text-muted break-words">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="mt-2.5 flex gap-2 shrink-0">
                <input
                  type="text"
                  maxLength={240}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Mensaje..."
                  className="flex-1 rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-ink placeholder-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg cursor-pointer"
                  aria-label="Enviar"
                >
                  <Send size={14} />
                </button>
              </form>
            </section>
          ) : (
            <section className="rounded-2xl border border-line bg-surface p-4 theme-shadow space-y-2 text-xs text-muted">
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
                Modo {gameMode === 'classic' ? 'Clásico' : gameMode === 'blitz' ? 'Relámpago' : 'Arcano'}
              </h2>
              <p>
                Lleva tus 10 fichas al triángulo opuesto antes que tus rivales. Puedes dar pasos
                cortos o encadenar saltos sobre cualquier ficha.
              </p>
              <p className="text-[11px]">
                Consejo: toca tus propias fichas incluso cuando no sea tu turno para visualizar tus
                rutas y planear tu próxima jugada.
              </p>
            </section>
          )}
        </aside>
      </main>

      {/* Mobile chat drawer */}
      {isOnline && showChat && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/60 backdrop-blur-sm lg:hidden">
          <div className="w-full rounded-t-3xl border-t border-line bg-surface p-4 pb-safe max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-ink">Chat de partida</h3>
              <button
                type="button"
                onClick={() => setShowChat(false)}
                className="rounded-lg p-1.5 text-muted hover:text-ink cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 mb-3">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-muted text-center py-6">Sin mensajes todavía.</p>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      m.senderUid === profile.uid
                        ? 'border-accent/40 bg-deep ml-6'
                        : 'border-line-subtle bg-elevated mr-6'
                    }`}
                  >
                    <div className="font-semibold text-ink">{m.senderName}</div>
                    <div className="text-muted break-words">{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                maxLength={240}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Escribe un mensaje..."
                className="flex-1 rounded-xl border border-line bg-elevated px-3.5 py-2.5 text-xs text-ink placeholder-muted"
              />
              <button
                type="submit"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg cursor-pointer"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Quick In-Game Estilo Modal */}
      {showStyleModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setShowStyleModal(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-line bg-surface p-4 pb-safe max-h-[82vh] flex flex-col theme-shadow"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-ink">Estilo de partida</h3>
              <button
                type="button"
                onClick={() => setShowStyleModal(false)}
                className="rounded-lg p-1.5 text-muted hover:text-ink cursor-pointer"
                aria-label="Cerrar estilo"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-elevated p-1 mb-3">
              <button
                type="button"
                onClick={() => setStyleTab('board')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  styleTab === 'board' ? 'bg-accent text-accent-fg' : 'text-muted hover:text-ink'
                }`}
              >
                Tableros
              </button>
              <button
                type="button"
                onClick={() => setStyleTab('piece')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  styleTab === 'piece' ? 'bg-accent text-accent-fg' : 'text-muted hover:text-ink'
                }`}
              >
                Fichas
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-2 pr-1">
              {styleTab === 'board'
                ? BOARD_THEME_SPECS.map((spec) => {
                    const active = profile.boardTheme === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => onUpdateProfile?.({ boardTheme: spec.id })}
                        className={`rounded-xl border p-2 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          active ? 'border-accent bg-deep' : 'border-line-subtle bg-elevated hover:border-line'
                        }`}
                      >
                        <BoardThemePreview theme={spec} size={46} />
                        <span className="text-[10px] font-semibold text-ink text-center leading-tight line-clamp-1">
                          {spec.label}
                        </span>
                      </button>
                    );
                  })
                : PIECE_STYLE_SPECS.map((spec) => {
                    const active = profile.pieceStyle === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => onUpdateProfile?.({ pieceStyle: spec.id })}
                        className={`rounded-xl border p-2 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          active ? 'border-accent bg-deep' : 'border-line-subtle bg-elevated hover:border-line'
                        }`}
                      >
                        <PiecePreview styleId={spec.id} cornerId={viewerCornerId} size={40} />
                        <span className="text-[10px] font-semibold text-ink text-center leading-tight line-clamp-1">
                          {spec.label}
                        </span>
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>
      )}

      {/* Quick Reglas Modal */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 theme-shadow space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-ink">
                Reglas · {gameMode === 'classic' ? 'Clásico' : gameMode === 'blitz' ? 'Relámpago' : 'Arcano'}
              </h3>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="rounded-lg p-1 text-muted hover:text-ink cursor-pointer"
                aria-label="Cerrar reglas"
              >
                <X size={18} />
              </button>
            </div>
            <ul className="space-y-2 text-xs text-muted leading-relaxed">
              <li>
                <strong className="text-ink">Objetivo:</strong> lleva tus 10 fichas al triángulo
                opuesto antes que tus rivales.
              </li>
              <li>
                <strong className="text-ink">Movimientos:</strong> avanza una casilla adyacente o
                salta sobre cualquier ficha en cadena durante el mismo turno.
              </li>
              <li>
                <strong className="text-ink">Vista previa:</strong> toca tus fichas fuera de tu
                turno para planear tus próximos movimientos.
              </li>
              {gameMode === 'blitz' && (
                <li>
                  <strong className="text-ink">Relámpago:</strong> cada salto que te acerca a la
                  meta suma +5s (máximo +15s por turno).
                </li>
              )}
              {gameMode === 'arcane' && (
                <li>
                  <strong className="text-ink">Arcano:</strong> recoge runas del centro para
                  obtener poderes especiales como Congelar, Muro o Doble paso.
                </li>
              )}
            </ul>
            <button
              type="button"
              onClick={() => setShowRulesModal(false)}
              className="w-full rounded-xl bg-accent py-2.5 text-xs font-semibold text-accent-fg cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Resign / Host Terminate confirmation dialog */}
      {confirmResign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-line bg-surface p-5 text-center theme-shadow">
            <h3 className="font-display text-lg font-bold text-ink">
              {!isOnline
                ? '¿Terminar la partida?'
                : isOnlineHost
                  ? '¿Finalizar la sala?'
                  : '¿Abandonar la partida?'}
            </h3>
            <p className="mt-1.5 text-xs text-muted">
              {!isOnline
                ? 'Al rendirte se finalizará la partida local por completo.'
                : isOnlineHost
                  ? 'Como anfitrión puedes terminar la partida para toda la sala de inmediato.'
                  : 'Contará como rendición en la sala.'}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {isOnlineHost ? (
                <>
                  <button
                    type="button"
                    onClick={handleTerminateAsHost}
                    className="w-full rounded-xl bg-danger py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Terminar partida para todos
                  </button>
                  {activePlayerCount >= 3 && (
                    <button
                      type="button"
                      onClick={handleResign}
                      className="w-full rounded-xl border border-danger/50 bg-danger-bg py-2.5 text-xs font-semibold text-danger-ink cursor-pointer"
                    >
                      Solo rendirme yo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmResign(false)}
                    className="w-full rounded-xl border border-line bg-elevated py-2.5 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmResign(false)}
                    className="rounded-xl border border-line bg-elevated py-2.5 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleResign}
                    className="rounded-xl bg-danger py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {!isOnline ? 'Terminar' : 'Rendirse'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Terminated / no-winner end overlay (host ended room OR local surrender without single winner) */}
      {status === 'finished' && (onlineRoom?.endReason === 'terminated' || winnerCornerId === null) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-line bg-surface p-6 text-center theme-shadow space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-danger/40 bg-danger-bg text-danger-ink">
              <Flag size={22} />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-ink">Partida finalizada</h3>
              <p className="mt-1.5 text-xs text-muted leading-relaxed">
                {onlineRoom?.endReason === 'terminated'
                  ? `El anfitrión${onlineRoom.endedByName ? ` (${onlineRoom.endedByName})` : ''} terminó la partida de la sala.`
                  : 'La partida local ha terminado.'}
              </p>
            </div>
            <div className="text-[11px] font-mono-num text-muted">
              Movimientos jugados: {moveCount}
            </div>
            <div className="grid grid-cols-1 gap-2 pt-1">
              {!isOnline ? (
                <button
                  type="button"
                  onClick={handleRematch}
                  className="w-full rounded-xl bg-accent py-2.5 text-xs font-semibold text-accent-fg cursor-pointer"
                >
                  Jugar otra vez
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCreateNewRoom}
                  className="w-full rounded-xl bg-accent py-2.5 text-xs font-semibold text-accent-fg cursor-pointer"
                >
                  Crear nueva sala
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="w-full rounded-xl border border-line bg-elevated py-2.5 text-xs font-semibold text-ink cursor-pointer"
              >
                Volver al inicio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory overlay */}
      {status === 'finished' && onlineRoom?.endReason !== 'terminated' && winnerCornerId !== null && (
        <VictoryOverlay
          winnerName={winnerPlayer?.name ?? 'Jugador'}
          winnerCornerId={winnerCornerId}
          isCurrentUserWinner={isOnline ? winnerUid === profile.uid : winnerUid === 'local_0'}
          isOnline={isOnline}
          moveCount={moveCount}
          eloResult={eloResult}
          onRematch={handleRematch}
          onCreateNewRoom={handleCreateNewRoom}
          onExit={onExit}
        />
      )}
    </div>
  );
};
