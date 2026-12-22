import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Flag,
  MessageSquare,
  RotateCw,
  Send,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { StarBoard } from '../components/StarBoard';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { pickCpuMove } from '../game/ai';
import { createInitialBoardState, getProgressPercent } from '../game/board';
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

interface GameViewProps {
  profile: UserProfile;
  onlineRoom: OnlineRoom | null;
  localConfig: LocalGameConfig | null;
  onExit: () => void;
  onEnterNewOnlineRoom: (room: OnlineRoom) => void;
  onProfileDeltaApplied: (eloResult: EloSettlementResult) => void;
}

interface LocalMatchState {
  gameMode: GameMode;
  players: RoomPlayer[];
  boardState: string;
  currentCornerId: CornerId;
  moveCount: number;
  lastMove: LastMoveInfo | null;
  status: 'playing' | 'finished';
  winnerCornerId: CornerId | null;
  winnerUid: string | null;
  arcaneState: ArcaneState | null;
  blitzState: BlitzState | null;
  turnTimer: number;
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
  onExit,
  onEnterNewOnlineRoom,
  onProfileDeltaApplied,
}) => {
  const isOnline = Boolean(onlineRoom);
  const [localState, setLocalState] = useState<LocalMatchState | null>(() =>
    localConfig ? createLocalMatch(localConfig, profile) : null,
  );

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [activePowerTargeting, setActivePowerTargeting] = useState<ArcanePowerType | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(false);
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

  const turnStartMsRef = useRef<number>(Date.now());
  useEffect(() => {
    turnStartMsRef.current = Date.now();
    setSelectedKey(null);
    setActivePowerTargeting(null);
  }, [currentCornerId, moveCount]);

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
    }, 620);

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
    if (!victorySoundRef.current) {
      victorySoundRef.current = true;
      playVictorySound(soundOpts);
    }
    if (isOnline && onlineRoom && !settledRef.current) {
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
  }, [status, isOnline, onlineRoom, profile.uid, soundOpts, onProfileDeltaApplied]);

  // Legal moves map for selected piece
  const legalMoves = useMemo<Map<string, ValidMoveOption>>(() => {
    if (!selectedKey || !canHumanAct || activePowerTargeting) return new Map();
    return getLegalMovesForPiece(boardState, selectedKey, currentCornerId, arcaneState, blitzState);
  }, [selectedKey, canHumanAct, activePowerTargeting, boardState, currentCornerId, arcaneState, blitzState]);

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
    if (!canHumanAct) return;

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
    if (moveTargets.size > 0 || (selectedKey === key)) {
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

  const handleResign = async () => {
    setConfirmResign(false);
    if (isOnline && onlineRoom) {
      await resignOnlineRoom(onlineRoom.roomCode, profile.uid);
      onExit();
    } else if (localState) {
      const nextPlayers = localState.players.map((p) =>
        p.cornerId === currentCornerId ? { ...p, resigned: true } : p,
      );
      const remaining = countActivePlayers(nextPlayers);
      if (remaining.length <= 1) {
        const winner = remaining[0] ?? null;
        setLocalState({
          ...localState,
          players: nextPlayers,
          status: 'finished',
          winnerCornerId: winner?.cornerId ?? null,
          winnerUid: winner?.uid ?? null,
        });
      } else {
        setLocalState({
          ...localState,
          players: nextPlayers,
          currentCornerId: findNextActiveCorner(nextPlayers, currentCornerId),
        });
      }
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

  return (
    <div className="min-h-dvh flex flex-col bg-[#0B0A10] pt-safe pb-safe pl-safe pr-safe">
      {/* Compact top HUD */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 border-b border-[#262238]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#342F4C] bg-[#161421] text-white hover:border-[#7C3AED] cursor-pointer"
            aria-label="Salir"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm sm:text-base font-bold text-white truncate">
                {gameMode === 'classic' ? 'Clásico' : gameMode === 'blitz' ? 'Blitz' : 'Arcano'}
              </span>
              {onlineRoom && (
                <span className="font-mono-num text-xs text-[#9490A8]">{onlineRoom.roomCode}</span>
              )}
            </div>
            <p className="text-[11px] text-[#9490A8] truncate">
              {currentPlayer ? (
                <>
                  Turno de{' '}
                  <span style={{ color: CORNER_COLORS[currentPlayer.cornerId].glow }} className="font-semibold">
                    {currentPlayer.name}
                  </span>
                </>
              ) : (
                'Partida en curso'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={rotateView}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#342F4C] bg-[#161421] text-[#9490A8] hover:text-white cursor-pointer"
            aria-label="Rotar tablero"
            title="Rotar tablero"
          >
            <RotateCw size={16} />
          </button>
          {isOnline && (
            <button
              type="button"
              onClick={() => setShowChat((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#342F4C] bg-[#161421] text-[#9490A8] hover:text-white cursor-pointer lg:hidden"
              aria-label="Chat"
            >
              <MessageSquare size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmResign(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#342F4C] bg-[#161421] text-[#9490A8] hover:border-[#EF4444] hover:text-[#EF4444] cursor-pointer"
            aria-label="Rendirse"
            title="Rendirse"
          >
            <Flag size={16} />
          </button>
        </div>
      </header>

      {/* Main layout: board + side panel on desktop, stacked on mobile */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-2 sm:px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Board column */}
        <div className="lg:col-span-8 flex flex-col items-center">
          {statusToast && (
            <div className="mb-2 rounded-xl border border-[#342F4C] bg-[#1D1A2B] px-3.5 py-1.5 text-xs font-medium text-white animate-fade-in-up">
              {statusToast}
            </div>
          )}

          {activePowerTargeting && (
            <div className="mb-2 flex items-center gap-3 rounded-xl border border-[#7C3AED] bg-[#1F1C2E] px-3.5 py-2 text-xs text-white">
              <Sparkles size={14} style={{ color: ARCANE_POWER_META[activePowerTargeting].color }} />
              <span>{ARCANE_POWER_META[activePowerTargeting].desc}</span>
              <button
                type="button"
                onClick={() => setActivePowerTargeting(null)}
                className="text-[#9490A8] hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <StarBoard
            boardState={boardState}
            activeCorners={activeCorners}
            viewerCornerId={viewerCornerId}
            currentCornerId={currentCornerId}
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
          />

          {/* Arcane power inventory bar directly below board for thumb reach */}
          {gameMode === 'arcane' && (
            <div className="mt-3 w-full max-w-[540px] rounded-2xl border border-[#342F4C] bg-[#161421] p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#9490A8]">
                <Sparkles size={15} className="text-[#9D6BFF]" />
                <span>Poderes</span>
              </div>
              <div className="flex items-center gap-2">
                {myInventory.length === 0 ? (
                  <span className="text-xs text-[#9490A8]">Recoge runas del centro</span>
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
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-40 cursor-pointer"
                        style={{
                          borderColor: selected ? '#FFFFFF' : meta.color,
                          backgroundColor: selected ? '#1F1C2E' : '#0B0A10',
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
        </div>

        {/* Side HUD: players, progress, Blitz clocks, and online room chat */}
        <aside className="lg:col-span-4 space-y-3">
          <section className="rounded-2xl border border-[#342F4C] bg-[#161421] p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold text-white">Jugadores</h2>
              <span className="font-mono-num text-xs text-[#9490A8]">Mov. {moveCount}</span>
            </div>
            <div className="space-y-2">
              {players.map((p) => {
                const col = CORNER_COLORS[p.cornerId];
                const isTurn = status === 'playing' && p.cornerId === currentCornerId;
                const progress = getProgressPercent(boardState, p.cornerId);
                const isBot = Boolean(p.isBot || p.uid.startsWith('cpu_'));
                const presence = onlineRoom?.presence?.[p.uid];
                const seenMs =
                  typeof presence?.seenAt === 'number'
                    ? presence.seenAt
                    : presence?.seenAt?.toMillis?.() ?? 0;
                const isOnlineNow =
                  !isOnline || isBot || (presence?.active && Date.now() - seenMs <= PRESENCE_GRACE_MS);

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
                    className={`rounded-xl border px-3 py-2.5 transition-colors ${
                      isTurn
                        ? 'border-[#FFFFFF]/60 bg-[#1F1C2E]'
                        : 'border-[#262238] bg-[#0B0A10]'
                    } ${p.resigned || p.timedOut ? 'opacity-45' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                          style={{ borderColor: col.primary, backgroundColor: '#161421' }}
                        >
                          {isBot ? (
                            <Bot size={14} style={{ color: col.glow }} />
                          ) : (
                            <AvatarIcon avatarId={p.avatarId ?? 'moon'} size={14} className="text-white" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{p.name}</div>
                          <div className="text-[11px] text-[#9490A8]">
                            <span style={{ color: col.glow }}>{col.name}</span>
                            {p.resigned ? ' · Rendido' : p.timedOut ? ' · Sin tiempo' : !isOnlineNow ? ' · Reconectando' : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {clockMs !== null ? (
                          <div
                            className={`inline-flex items-center gap-1 font-mono-num text-sm font-bold ${
                              clockMs <= 5000 ? 'text-[#EF4444]' : 'text-white'
                            }`}
                          >
                            <Timer size={12} />
                            <span>{formatClock(clockMs)}</span>
                          </div>
                        ) : (
                          <span className="font-mono-num text-xs font-semibold text-[#9490A8]">
                            {progress}%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Crisp 3px progress bar */}
                    <div className="mt-2 h-1 w-full rounded-full bg-[#262238] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${progress}%`, backgroundColor: col.primary }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Desktop online room chat */}
          {isOnline && (
            <section className="hidden lg:flex rounded-2xl border border-[#342F4C] bg-[#161421] p-4 flex-col h-[270px]">
              <h2 className="font-display text-sm font-bold text-white mb-2.5">Chat de partida</h2>
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-[#9490A8] text-center py-6">Sin mensajes todavía.</p>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                        m.senderUid === profile.uid
                          ? 'border-[#7C3AED]/40 bg-[#1F1C2E] ml-5'
                          : 'border-[#262238] bg-[#0B0A10] mr-5'
                      }`}
                    >
                      <span className="font-semibold text-white">{m.senderName}: </span>
                      <span className="text-[#9490A8] break-words">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendChat} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  maxLength={240}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Mensaje..."
                  className="flex-1 rounded-xl border border-[#342F4C] bg-[#0B0A10] px-3 py-2 text-xs text-white placeholder-[#9490A8] focus:border-[#7C3AED] focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED] text-white cursor-pointer"
                  aria-label="Enviar"
                >
                  <Send size={14} />
                </button>
              </form>
            </section>
          )}
        </aside>
      </main>

      {/* Mobile chat drawer */}
      {isOnline && showChat && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/60 backdrop-blur-sm lg:hidden">
          <div className="w-full rounded-t-3xl border-t border-[#342F4C] bg-[#161421] p-4 pb-safe max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-white">Chat de partida</h3>
              <button
                type="button"
                onClick={() => setShowChat(false)}
                className="rounded-lg p-1.5 text-[#9490A8] hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 mb-3">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    m.senderUid === profile.uid
                      ? 'border-[#7C3AED]/40 bg-[#1F1C2E] ml-6'
                      : 'border-[#262238] bg-[#0B0A10] mr-6'
                  }`}
                >
                  <div className="font-semibold text-white">{m.senderName}</div>
                  <div className="text-[#9490A8] break-words">{m.text}</div>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                maxLength={240}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Escribe un mensaje..."
                className="flex-1 rounded-xl border border-[#342F4C] bg-[#0B0A10] px-3.5 py-2.5 text-xs text-white placeholder-[#9490A8]"
              />
              <button
                type="submit"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED] text-white cursor-pointer"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Resign confirmation dialog */}
      {confirmResign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-[#342F4C] bg-[#161421] p-5 text-center">
            <h3 className="font-display text-lg font-bold text-white">¿Abandonar la partida?</h3>
            <p className="mt-1.5 text-xs text-[#9490A8]">
              {isOnline ? 'Contará como rendición en la sala.' : 'El jugador actual quedará fuera de la partida.'}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResign(false)}
                className="rounded-xl border border-[#342F4C] bg-[#1D1A2B] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleResign}
                className="rounded-xl bg-[#EF4444] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                Rendirse
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory overlay */}
      {status === 'finished' && winnerCornerId !== null && (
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
