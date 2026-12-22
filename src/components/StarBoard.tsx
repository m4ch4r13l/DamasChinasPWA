import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  BOARD_EDGES,
  HOLE_BY_KEY,
  SORTED_HOLES,
  getBoardRotationDeg,
  getOppositeCorner,
  hexDistance,
  parseCoordKey,
} from '../game/board';
import {
  buildStarPath,
  drawCenterOrnament,
  drawBoardPattern,
  drawRimDecoration,
} from '../game/boardDecorations';
import { getBoardTheme, type BoardThemeSpec } from '../game/boardThemes';
import { cAlpha, rgba } from '../game/colorUtils';
import { ARCANE_POWER_META } from '../game/constants';
import { PIECE_PALETTES, drawPiece, resolvePieceStyleId } from '../game/pieceRenderer';
import type { ValidMoveOption } from '../game/rules';
import type {
  AnimationSpeed,
  ArcanePowerType,
  ArcaneState,
  BlitzState,
  BoardThemeId,
  CornerId,
  LastMoveInfo,
  PieceStyleId,
} from '../types/game';

interface StarBoardProps {
  boardState: string;
  activeCorners: CornerId[];
  viewerCornerId: CornerId;
  currentCornerId: CornerId;
  moveCount?: number;
  selectedKey: string | null;
  legalMoves: Map<string, ValidMoveOption>;
  lastMove: LastMoveInfo | null;
  arcaneState: ArcaneState | null;
  blitzState: BlitzState | null;
  boardTheme: BoardThemeId;
  pieceStyle: PieceStyleId;
  animationsEnabled: boolean;
  animationSpeed: AnimationSpeed;
  activePowerTargeting: ArcanePowerType | null;
  onHoleClick: (key: string) => void;
  interactive: boolean;
  canSelectPieces?: boolean;
  isPreviewSelection?: boolean;
}

const DEG = Math.PI / 180;

export function getHopTimings(speed: AnimationSpeed): { hopDurationMs: number; pauseBetweenHopsMs: number } {
  if (speed === 'slow') return { hopDurationMs: 360, pauseBetweenHopsMs: 85 };
  if (speed === 'fast') return { hopDurationMs: 145, pauseBetweenHopsMs: 28 };
  return { hopDurationMs: 250, pauseBetweenHopsMs: 55 };
}

export function getMoveAnimationDurationMs(pathLength: number, speed: AnimationSpeed): number {
  const hops = Math.max(0, pathLength - 1);
  if (hops === 0) return 0;
  const { hopDurationMs, pauseBetweenHopsMs } = getHopTimings(speed);
  return hops * (hopDurationMs + pauseBetweenHopsMs) + 120;
}

function easeInOutWave(timeMs: number, periodMs: number, min: number, max: number): number {
  const phase = (timeMs % (periodMs * 2)) / periodMs;
  const raw = phase <= 1 ? phase : 2 - phase; // 0..1..0 reverse
  const eased = 0.5 - 0.5 * Math.cos(raw * Math.PI);
  return min + (max - min) * eased;
}

function projectPoint(
  q: number,
  r: number,
  cx: number,
  cy: number,
  s: number,
  rotDeg: number,
): [number, number] {
  const nx = Math.sqrt(3) * (q + r * 0.5);
  const ny = 1.5 * r;
  const rad = rotDeg * DEG;
  const c = Math.cos(rad);
  const sn = Math.sin(rad);
  return [cx + (nx * c - ny * sn) * s, cy + (nx * sn + ny * c) * s];
}

function drawCornerWedge(
  ctx: CanvasRenderingContext2D,
  cornerId: CornerId,
  cx: number,
  cy: number,
  s: number,
  rotDeg: number,
  theme: BoardThemeSpec,
  isActive: boolean,
): void {
  const palette = PIECE_PALETTES[cornerId];
  const tipAngle = (90 + cornerId * 60 + rotDeg) * DEG;
  const leftAngle = (90 + cornerId * 60 - 30 + rotDeg) * DEG;
  const rightAngle = (90 + cornerId * 60 + 30 + rotDeg) * DEG;

  const tipX = cx + Math.cos(tipAngle) * s * 12.92;
  const tipY = cy + Math.sin(tipAngle) * s * 12.92;
  const leftX = cx + Math.cos(leftAngle) * s * 7.42;
  const leftY = cy + Math.sin(leftAngle) * s * 7.42;
  const rightX = cx + Math.cos(rightAngle) * s * 7.42;
  const rightY = cy + Math.sin(rightAngle) * s * 7.42;

  const baseAlpha = isActive ? theme.cornerInlayAlphaActive : theme.cornerInlayAlphaInactive;
  const g = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, s * 7.5);
  g.addColorStop(0, rgba(palette.primary, baseAlpha * 1.25));
  g.addColorStop(1, rgba(palette.primary, baseAlpha * 0.55));

  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(leftX, leftY);
  ctx.lineTo(rightX, rightY);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  ctx.strokeStyle = rgba(palette.primary, isActive ? 0.52 : 0.16);
  ctx.lineWidth = Math.max(s * 0.09, 1.1);
  ctx.lineJoin = 'round';
  ctx.stroke();

  if (isActive) {
    const gx = cx + Math.cos(tipAngle) * s * 13.78;
    const gy = cy + Math.sin(tipAngle) * s * 13.78;
    const gemR = s * 0.30;

    ctx.fillStyle = theme.filigreeBright;
    ctx.beginPath();
    ctx.arc(gx, gy, gemR * 1.25, 0, Math.PI * 2);
    ctx.fill();

    const gg = ctx.createRadialGradient(
      gx - gemR * 0.25,
      gy - gemR * 0.25,
      0,
      gx - gemR * 0.25,
      gy - gemR * 0.25,
      gemR * 1.3,
    );
    gg.addColorStop(0, palette.highlight);
    gg.addColorStop(0.5, palette.primary);
    gg.addColorStop(1, palette.deep);
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(gx, gy, gemR, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderStaticLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: BoardThemeSpec,
  rotDeg: number,
  activeCorners: CornerId[],
): void {
  ctx.clearRect(0, 0, width, height);

  const minDim = Math.min(width, height);
  const cx = width / 2;
  const cy = height / 2;
  const s = (minDim * 0.435) / 12.6;
  const holeRadius = s * 0.56;
  const plinthR = s * 14.35;
  const activeSet = new Set<number>(activeCorners);

  // 1. Circular Plinth
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.56)';
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.85, plinthR * 1.02, 0, Math.PI * 2);
  ctx.fill();

  // 3D Extrusion
  ctx.fillStyle = theme.plinthExtrusion;
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.44, plinthR, 0, Math.PI * 2);
  ctx.fill();

  // Beveled Body
  const plinthGrad = ctx.createLinearGradient(
    cx - plinthR * 0.8,
    cy - plinthR * 0.8,
    cx + plinthR * 0.8,
    cy + plinthR * 0.8,
  );
  plinthGrad.addColorStop(0, theme.plinthTop);
  plinthGrad.addColorStop(0.5, theme.plinthMid);
  plinthGrad.addColorStop(1, theme.plinthBottom);
  ctx.fillStyle = plinthGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, plinthR, 0, Math.PI * 2);
  ctx.fill();

  // Thin metallic ring
  const ringGrad = ctx.createLinearGradient(
    cx - plinthR,
    cy - plinthR,
    cx + plinthR,
    cy + plinthR,
  );
  ringGrad.addColorStop(0, rgba(theme.filigreeBright, 0.65));
  ringGrad.addColorStop(0.5, rgba(theme.filigreeAccent, 0.22));
  ringGrad.addColorStop(1, rgba(theme.filigreeBright, 0.45));
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = Math.max(s * 0.14, 1.4);
  ctx.beginPath();
  ctx.arc(cx, cy, plinthR - s * 0.14, 0, Math.PI * 2);
  ctx.stroke();

  // Circular trench
  ctx.strokeStyle = theme.trenchColor;
  ctx.lineWidth = s * 1.05;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 12.1, 0, Math.PI * 2);
  ctx.stroke();

  // Trench outer edge
  ctx.strokeStyle = rgba(theme.filigreeAccent, 0.20);
  ctx.lineWidth = Math.max(s * 0.08, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 12.62, 0, Math.PI * 2);
  ctx.stroke();

  // Trench inner edge
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(s * 0.08, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 11.58, 0, Math.PI * 2);
  ctx.stroke();

  // Exterior rim decoration
  drawRimDecoration(ctx, theme, cx, cy, s, rotDeg);

  // 2. 12-vertex Star Body
  // Star shadow
  buildStarPath(ctx, cx, cy + s * 0.36, s * 13.75, s * 7.96, rotDeg);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();

  // Star beveled rim (outerPath)
  buildStarPath(ctx, cx, cy, s * 13.65, s * 7.90, rotDeg);
  const rimGrad = ctx.createLinearGradient(cx - 12 * s, cy - 12 * s, cx + 12 * s, cy + 12 * s);
  rimGrad.addColorStop(0, theme.starRimLight);
  rimGrad.addColorStop(0.5, theme.starRimMid);
  rimGrad.addColorStop(1, theme.starRimDark);
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = rgba(theme.filigreeBright, 0.32);
  ctx.lineWidth = Math.max(s * 0.09, 1.1);
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Playable surface (innerPath)
  buildStarPath(ctx, cx, cy, s * 13.05, s * 7.50, rotDeg);
  const surfGrad = ctx.createRadialGradient(cx - 2.4 * s, cy - 2.8 * s, 0, cx - 2.4 * s, cy - 2.8 * s, 15.2 * s);
  surfGrad.addColorStop(0, theme.surfaceLight);
  surfGrad.addColorStop(0.55, theme.surfaceMid);
  surfGrad.addColorStop(1, theme.surfaceDeep);
  ctx.fillStyle = surfGrad;
  ctx.fill();

  // Clipped procedural surface pattern
  ctx.save();
  buildStarPath(ctx, cx, cy, s * 13.05, s * 7.50, rotDeg);
  ctx.clip();
  drawBoardPattern(ctx, theme, cx, cy, s, rotDeg);
  ctx.restore();

  // Double filigree stroke on innerPath
  buildStarPath(ctx, cx, cy, s * 13.05, s * 7.50, rotDeg);
  ctx.strokeStyle = rgba(theme.filigreeBright, 0.70);
  ctx.lineWidth = Math.max(s * 0.14, 1.5);
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 3. Central Hexagonal Medallion
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (120 + i * 60 + rotDeg) * DEG;
    const x = cx + Math.cos(a) * s * 7.45;
    const y = cy + Math.sin(a) * s * 7.45;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(theme.centerHexTint, 0.22);
  ctx.fill();
  ctx.strokeStyle = rgba(theme.filigreeAccent, 0.48);
  ctx.lineWidth = Math.max(s * 0.11, 1.2);
  ctx.stroke();

  // Concentric rings
  ctx.strokeStyle = rgba(theme.filigreeAccent, 0.30);
  ctx.lineWidth = Math.max(s * 0.08, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 2.55, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = rgba(theme.filigreeBright, 0.36);
  ctx.lineWidth = Math.max(s * 0.09, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 1.15, 0, Math.PI * 2);
  ctx.stroke();

  // Mini star
  buildStarPath(ctx, cx, cy, s * 2.45, s * 1.15, rotDeg);
  ctx.fillStyle = rgba(theme.filigreeAccent, 0.14);
  ctx.fill();
  ctx.strokeStyle = rgba(theme.filigreeBright, 0.26);
  ctx.lineWidth = Math.max(s * 0.07, 0.9);
  ctx.stroke();

  // Special central ornament (LAVENDER_LACE, CYBER_PCB, SAKURA_BLOSSOM)
  drawCenterOrnament(ctx, theme, cx, cy, s, rotDeg);

  // 4. Six Corner Wedges
  for (let c = 0; c < 6; c++) {
    drawCornerWedge(ctx, c as CornerId, cx, cy, s, rotDeg, theme, activeSet.has(c));
  }

  // 5. Lattice lines between neighbor holes
  ctx.save();
  ctx.lineCap = 'round';
  if (theme.patternStyle === 'CYBER_PCB') {
    ctx.strokeStyle = rgba(theme.filigreeAccent, 0.14);
    ctx.lineWidth = Math.max(s * 0.20, 2.2);
    ctx.beginPath();
    for (const [a, b] of BOARD_EDGES) {
      const [ax, ay] = projectPoint(a.q, a.r, cx, cy, s, rotDeg);
      const [bx, by] = projectPoint(b.q, b.r, cx, cy, s, rotDeg);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = cAlpha(theme.grooveLine);
  ctx.lineWidth = Math.max(s * 0.085, 1.2);
  if (theme.dashedLatticeLines) {
    ctx.setLineDash([s * 0.30, s * 0.24]);
  }
  ctx.beginPath();
  for (const [a, b] of BOARD_EDGES) {
    const [ax, ay] = projectPoint(a.q, a.r, cx, cy, s, rotDeg);
    const [bx, by] = projectPoint(b.q, b.r, cx, cy, s, rotDeg);
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
  }
  ctx.stroke();
  ctx.restore();

  // 6. All 121 sunken concave holes
  for (const hole of SORTED_HOLES) {
    const [hx, hy] = projectPoint(hole.q, hole.r, cx, cy, s, rotDeg);

    // Lip highlight
    ctx.fillStyle = cAlpha(theme.holeLipHighlight);
    ctx.beginPath();
    ctx.arc(hx + holeRadius * 0.09, hy + holeRadius * 0.12, holeRadius * 1.07, 0, Math.PI * 2);
    ctx.fill();

    // Concave recess gradient
    const rg = ctx.createRadialGradient(
      hx + holeRadius * 0.24,
      hy + holeRadius * 0.26,
      0,
      hx + holeRadius * 0.24,
      hy + holeRadius * 0.26,
      holeRadius * 1.20,
    );
    rg.addColorStop(0, theme.holeRecess);
    rg.addColorStop(1, theme.holeInnerShadow);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(hx, hy, holeRadius, 0, Math.PI * 2);
    ctx.fill();

    // Active home corner tint dot
    if (hole.homeCorner !== null && activeSet.has(hole.homeCorner)) {
      ctx.fillStyle = rgba(PIECE_PALETTES[hole.homeCorner].primary, 0.34);
      ctx.beginPath();
      ctx.arc(hx, hy, holeRadius * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export const StarBoard: React.FC<StarBoardProps> = ({
  boardState,
  activeCorners,
  viewerCornerId,
  currentCornerId,
  moveCount = 0,
  selectedKey,
  legalMoves,
  lastMove,
  arcaneState,
  blitzState,
  boardTheme,
  pieceStyle,
  animationsEnabled,
  animationSpeed,
  activePowerTargeting,
  onHoleClick,
  interactive,
  canSelectPieces = false,
  isPreviewSelection = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 0,
    height: 0,
    dpr: 1,
  });
  const staticCacheKeyRef = useRef<string>('');

  const theme = useMemo(() => getBoardTheme(boardTheme), [boardTheme]);
  const resolvedPieceStyle = useMemo(() => resolvePieceStyleId(pieceStyle), [pieceStyle]);
  const targetRotDeg = getBoardRotationDeg(viewerCornerId);

  // Smooth rotation tracking with shortest angular delta in [-180, 180]
  const rotRef = useRef<{ current: number; from: number; target: number; startMs: number }>({
    current: targetRotDeg,
    from: targetRotDeg,
    target: targetRotDeg,
    startMs: 0,
  });

  useEffect(() => {
    const r = rotRef.current;
    if (Math.abs(r.target - targetRotDeg) < 0.01) return;
    let delta = ((targetRotDeg - r.current + 540) % 360) - 180;
    if (delta === -180) delta = 180;
    r.from = r.current;
    r.target = r.current + delta;
    r.startMs = performance.now();
    if (!animationsEnabled) {
      r.current = targetRotDeg;
      r.target = targetRotDeg;
    }
  }, [targetRotDeg, animationsEnabled]);

  // FIFO multi-hop flight animation queue & landing ripples
  interface QueuedFlight {
    sig: string;
    path: string[];
    cornerId: CornerId;
    startMs: number; // -1 until first rendered frame so elapsed never starts negative
    toKey: string;
    boardAfter: string;
    lastMoveInfo: LastMoveInfo;
    lastHopLanded: number;
  }

  interface ActiveRipple {
    key: string;
    highlight: string;
    startMs: number;
    durationMs: number;
    scale: number;
    alpha: number;
  }

  const flightQueueRef = useRef<QueuedFlight[]>([]);
  const ripplesRef = useRef<ActiveRipple[]>([]);
  const lastSeenMoveSigRef = useRef<string>('');
  const mountedMoveInitRef = useRef<boolean>(false);

  useEffect(() => {
    const hasPath = Boolean(lastMove && lastMove.path && lastMove.path.length >= 2);
    const sig = hasPath ? `${moveCount}:${lastMove!.playerSlot}:${lastMove!.path.join('>')}` : '';

    // On very first mount, record any already-existing move so opening an ongoing room
    // doesn't replay an old jump unexpectedly.
    if (!mountedMoveInitRef.current) {
      mountedMoveInitRef.current = true;
      lastSeenMoveSigRef.current = sig;
      return;
    }

    if (!hasPath || !lastMove) {
      if (moveCount === 0) {
        flightQueueRef.current = [];
        ripplesRef.current = [];
        lastSeenMoveSigRef.current = '';
      }
      return;
    }

    if (sig === lastSeenMoveSigRef.current) return;
    lastSeenMoveSigRef.current = sig;

    if (!animationsEnabled) {
      flightQueueRef.current = [];
      ripplesRef.current = [];
      return;
    }

    const toKey = lastMove.path[lastMove.path.length - 1];
    // Cap queue to prevent huge backlog if tab was backgrounded
    if (flightQueueRef.current.length >= 4) {
      flightQueueRef.current.shift();
    }
    flightQueueRef.current.push({
      sig,
      path: [...lastMove.path],
      cornerId: lastMove.playerSlot,
      startMs: -1,
      toKey,
      boardAfter: boardState,
      lastMoveInfo: lastMove,
      lastHopLanded: -1,
    });
  }, [lastMove, moveCount, boardState, animationsEnabled]);

  // Keep latest props in a ref for smooth 60fps RAF loop without recreating listeners
  const propsRef = useRef({
    boardState,
    activeCorners,
    currentCornerId,
    selectedKey,
    legalMoves,
    lastMove,
    arcaneState,
    blitzState,
    theme,
    resolvedPieceStyle,
    animationsEnabled,
    animationSpeed,
    activePowerTargeting,
    isPreviewSelection,
  });
  propsRef.current = {
    boardState,
    activeCorners,
    currentCornerId,
    selectedKey,
    legalMoves,
    lastMove,
    arcaneState,
    blitzState,
    theme,
    resolvedPieceStyle,
    animationsEnabled,
    animationSpeed,
    activePowerTargeting,
    isPreviewSelection,
  };

  // Resize observer for crisp Retina sizing
  useEffect(() => {
    const el = containerRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const side = Math.max(120, Math.round(Math.min(rect.width, rect.height || rect.width)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      sizeRef.current = { width: side, height: side, dpr };
      canvas.width = Math.round(side * dpr);
      canvas.height = Math.round(side * dpr);
      canvas.style.width = `${side}px`;
      canvas.style.height = `${side}px`;
      staticCacheKeyRef.current = '';
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Main render loop (Layer 0 + cached Layer 1 + Layer 2)
  useEffect(() => {
    let rafId = 0;

    const drawFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      const { width, height, dpr } = sizeRef.current;
      if (canvas && width > 0 && height > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const p = propsRef.current;
          const rotState = rotRef.current;

          // Advance smooth rotation
          if (Math.abs(rotState.current - rotState.target) > 0.05) {
            const elapsed = nowMs - rotState.startMs;
            const t = Math.min(1, elapsed / 380);
            const eased = 1 - Math.pow(1 - t, 3);
            rotState.current = rotState.from + (rotState.target - rotState.from) * eased;
            if (t >= 1) {
              rotState.current = ((rotState.target % 360) + 360) % 360;
              rotState.target = rotState.current;
            }
          }
          const rotDeg = rotState.current;

          const minDim = Math.min(width, height);
          const cx = width / 2;
          const cy = height / 2;
          const s = (minDim * 0.435) / 12.6;
          const holeRadius = s * 0.56;
          const marbleRadius = s * 0.70;
          const plinthR = s * 14.35;

          const beaconAlpha = p.animationsEnabled
            ? easeInOutWave(nowMs, 1200, 0.36, 0.82)
            : 0.64;
          const pulse = p.animationsEnabled ? easeInOutWave(nowMs, 820, 0.88, 1.14) : 1.0;

          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);

          // [CAPA 0 - Fondo dinámico detrás del plato]
          const turnPalette = PIECE_PALETTES[p.currentCornerId];
          const haloR = plinthR * 1.12;
          const ambientGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
          ambientGrad.addColorStop(0, rgba(turnPalette.primary, 0.20 * beaconAlpha));
          ambientGrad.addColorStop(0.5, rgba(p.theme.filigreeAccent, 0.10));
          ambientGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = ambientGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
          ctx.fill();

          // [CAPA 1 - Estática cacheada]
          const cacheKey = `${p.theme.id}|${width}|${dpr}|${rotDeg.toFixed(1)}|${p.activeCorners.join(',')}`;
          if (!staticCanvasRef.current) {
            staticCanvasRef.current = document.createElement('canvas');
          }
          if (staticCacheKeyRef.current !== cacheKey) {
            const off = staticCanvasRef.current;
            off.width = Math.round(width * dpr);
            off.height = Math.round(height * dpr);
            const octx = off.getContext('2d');
            if (octx) {
              octx.setTransform(dpr, 0, 0, dpr, 0, 0);
              renderStaticLayer(octx, width, height, p.theme, rotDeg, p.activeCorners);
            }
            staticCacheKeyRef.current = cacheKey;
          }
          ctx.drawImage(staticCanvasRef.current, 0, 0, width, height);

          // [CAPA 2 - Dinámica]
          // 1. Dynamic turn beacon (primary + opposite)
          const drawBeacon = (cornerId: CornerId, isPrimary: boolean) => {
            const pal = PIECE_PALETTES[cornerId];
            const tipAngle = (90 + cornerId * 60 + rotDeg) * DEG;
            const leftAngle = (90 + cornerId * 60 - 30 + rotDeg) * DEG;
            const rightAngle = (90 + cornerId * 60 + 30 + rotDeg) * DEG;
            const tipX = cx + Math.cos(tipAngle) * s * 12.92;
            const tipY = cy + Math.sin(tipAngle) * s * 12.92;
            const leftX = cx + Math.cos(leftAngle) * s * 7.42;
            const leftY = cy + Math.sin(leftAngle) * s * 7.42;
            const rightX = cx + Math.cos(rightAngle) * s * 7.42;
            const rightY = cy + Math.sin(rightAngle) * s * 7.42;

            const baseA = (isPrimary ? 0.14 : 0.08) * beaconAlpha;
            const bg = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, s * 7.5);
            bg.addColorStop(0, rgba(pal.primary, baseA * 1.25));
            bg.addColorStop(1, rgba(pal.primary, baseA * 0.45));
            ctx.beginPath();
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(leftX, leftY);
            ctx.lineTo(rightX, rightY);
            ctx.closePath();
            ctx.fillStyle = bg;
            ctx.fill();

            if (isPrimary) {
              ctx.strokeStyle = rgba(p.theme.filigreeBright, 0.55 + 0.40 * beaconAlpha);
              ctx.lineWidth = Math.max(s * 0.15, 1.2);
              ctx.stroke();

              const gx = cx + Math.cos(tipAngle) * s * 13.78;
              const gy = cy + Math.sin(tipAngle) * s * 13.78;
              const gemR = s * 0.42;

              const gh = ctx.createRadialGradient(gx, gy, 0, gx, gy, gemR * 2.1);
              gh.addColorStop(0, rgba(pal.highlight, 0.45 * beaconAlpha));
              gh.addColorStop(1, rgba(pal.highlight, 0));
              ctx.fillStyle = gh;
              ctx.beginPath();
              ctx.arc(gx, gy, gemR * 2.1, 0, Math.PI * 2);
              ctx.fill();

              const gg = ctx.createRadialGradient(
                gx - gemR * 0.25,
                gy - gemR * 0.25,
                0,
                gx - gemR * 0.25,
                gy - gemR * 0.25,
                gemR * 1.3,
              );
              gg.addColorStop(0, pal.highlight);
              gg.addColorStop(0.5, pal.primary);
              gg.addColorStop(1, pal.deep);
              ctx.fillStyle = gg;
              ctx.beginPath();
              ctx.arc(gx, gy, gemR, 0, Math.PI * 2);
              ctx.fill();
            }
          };

          drawBeacon(p.currentCornerId, true);
          drawBeacon(getOppositeCorner(p.currentCornerId), false);

          // Peek active flight first so trail & board state stay synchronized with animation
          let currentFlight = p.animationsEnabled ? flightQueueRef.current[0] ?? null : null;
          if (!p.animationsEnabled && flightQueueRef.current.length > 0) {
            flightQueueRef.current = [];
            currentFlight = null;
          }

          let flightDraw: {
            cx: number;
            cy: number;
            shadowX: number;
            shadowY: number;
            radius: number;
            cornerId: CornerId;
            trailPoints: Array<[number, number]>;
          } | null = null;
          let hiddenDestKey: string | null = null;
          let displayBoardState = p.boardState;
          let displayLastMove = p.lastMove;

          if (currentFlight && currentFlight.path.length >= 2) {
            if (currentFlight.startMs < 0) {
              currentFlight.startMs = nowMs;
            }
            const { hopDurationMs, pauseBetweenHopsMs } = getHopTimings(p.animationSpeed);
            const hopCount = currentFlight.path.length - 1;
            const segTotal = hopDurationMs + pauseBetweenHopsMs;
            const elapsed = Math.max(0, nowMs - currentFlight.startMs);
            const hopIndex = Math.floor(elapsed / segTotal);

            if (hopIndex >= hopCount) {
              ripplesRef.current.push({
                key: currentFlight.toKey,
                highlight: PIECE_PALETTES[currentFlight.cornerId].highlight,
                startMs: nowMs,
                durationMs: 360,
                scale: 1.55,
                alpha: 0.8,
              });
              flightQueueRef.current.shift();
              currentFlight = flightQueueRef.current[0] ?? null;
              if (currentFlight) {
                currentFlight.startMs = nowMs;
              }
            }
          }

          if (currentFlight && currentFlight.path.length >= 2) {
            if (currentFlight.startMs < 0) {
              currentFlight.startMs = nowMs;
            }
            const { hopDurationMs, pauseBetweenHopsMs } = getHopTimings(p.animationSpeed);
            const segTotal = hopDurationMs + pauseBetweenHopsMs;
            const elapsed = Math.max(0, nowMs - currentFlight.startMs);
            const hopIndex = Math.min(
              currentFlight.path.length - 2,
              Math.floor(elapsed / segTotal),
            );
            const segElapsed = elapsed - hopIndex * segTotal;
            const rawT = Math.min(1, Math.max(0, segElapsed / hopDurationMs));
            const easedT = 0.5 - 0.5 * Math.cos(rawT * Math.PI);

            // Spawn a subtle contact ripple each time the piece touches down on an intermediate hole
            if (rawT >= 1 && hopIndex > currentFlight.lastHopLanded && hopIndex < currentFlight.path.length - 2) {
              currentFlight.lastHopLanded = hopIndex;
              ripplesRef.current.push({
                key: currentFlight.path[hopIndex + 1],
                highlight: PIECE_PALETTES[currentFlight.cornerId].highlight,
                startMs: nowMs,
                durationMs: 220,
                scale: 1.05,
                alpha: 0.52,
              });
            }

            displayBoardState = currentFlight.boardAfter;
            displayLastMove = currentFlight.lastMoveInfo;
            hiddenDestKey = currentFlight.toKey;

            const fromKey = currentFlight.path[hopIndex];
            const toKey = currentFlight.path[hopIndex + 1];
            const fromH = HOLE_BY_KEY.get(fromKey);
            const toH = HOLE_BY_KEY.get(toKey);
            if (fromH && toH) {
              const [sx, sy] = projectPoint(fromH.q, fromH.r, cx, cy, s, rotDeg);
              const [tx, ty] = projectPoint(toH.q, toH.r, cx, cy, s, rotDeg);
              const groundX = sx + (tx - sx) * easedT;
              const groundY = sy + (ty - sy) * easedT;
              const isJump = hexDistance(parseCoordKey(fromKey), parseCoordKey(toKey)) >= 2;
              const liftFactor = Math.sin(easedT * Math.PI);
              const arcLift = liftFactor * s * (isJump ? 1.48 : 0.58);

              const trailPoints: Array<[number, number]> = [];
              for (let i = 0; i <= hopIndex; i++) {
                const th = HOLE_BY_KEY.get(currentFlight.path[i]);
                if (th) trailPoints.push(projectPoint(th.q, th.r, cx, cy, s, rotDeg));
              }
              trailPoints.push([groundX, groundY]);

              flightDraw = {
                cx: groundX,
                cy: groundY - arcLift,
                shadowX: groundX + s * 0.2,
                shadowY: groundY + s * 0.34 + arcLift * 0.3,
                radius: marbleRadius * (1 + (isJump ? 0.24 : 0.12) * liftFactor),
                cornerId: currentFlight.cornerId,
                trailPoints,
              };
            }
          }

          // 2. Last move trail (only when not currently flying, since flying piece renders its live trail)
          if (!flightDraw && displayLastMove?.path && displayLastMove.path.length >= 2) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            displayLastMove.path.forEach((k, idx) => {
              const h = HOLE_BY_KEY.get(k);
              if (!h) return;
              const [px, py] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.strokeStyle = rgba(p.theme.filigreeBright, 0.24);
            ctx.lineWidth = Math.max(s * 0.42, 3);
            ctx.stroke();

            ctx.strokeStyle = rgba(p.theme.filigreeBright, 0.85);
            ctx.lineWidth = Math.max(s * 0.16, 1.4);
            ctx.setLineDash([s * 0.34, s * 0.24]);
            ctx.stroke();
            ctx.restore();
          }

          // 3. Jump chain preview (path.length > 2)
          if (p.legalMoves.size > 0 && !p.activePowerTargeting) {
            ctx.save();
            ctx.strokeStyle = rgba(p.theme.jumpHintColor, p.isPreviewSelection ? 0.32 : 0.42);
            ctx.lineWidth = Math.max(s * 0.11, 1);
            ctx.setLineDash([s * 0.22, s * 0.22]);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (const opt of p.legalMoves.values()) {
              if (opt.pathKeys.length <= 2) continue;
              ctx.beginPath();
              opt.pathKeys.forEach((k, idx) => {
                const h = HOLE_BY_KEY.get(k);
                if (!h) return;
                const [px, py] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
                if (idx === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              });
              ctx.stroke();
            }
            ctx.restore();
          }

          // 4. Arcane runes / walls / decoy & Blitz stones on board
          if (p.arcaneState) {
            for (const rune of p.arcaneState.runes) {
              const h = HOLE_BY_KEY.get(rune.coord);
              if (!h || p.boardState[h.index] !== '.') continue;
              const [rx, ry] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
              const meta = ARCANE_POWER_META[rune.type];
              ctx.save();
              ctx.translate(rx, ry);
              ctx.fillStyle = rgba(meta.color, 0.28);
              ctx.strokeStyle = meta.color;
              ctx.lineWidth = Math.max(s * 0.11, 1.1);
              ctx.beginPath();
              ctx.moveTo(0, -s * 0.56);
              ctx.lineTo(s * 0.56, 0);
              ctx.lineTo(0, s * 0.56);
              ctx.lineTo(-s * 0.56, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = meta.color;
              ctx.beginPath();
              ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = `700 ${Math.max(8, Math.round(s * 0.42))}px sans-serif`;
              ctx.textAlign = 'center';
              ctx.fillText(String(rune.turnsLeft), 0, s * 0.85);
              ctx.restore();
            }

            for (const wallKey of Object.keys(p.arcaneState.walls)) {
              const h = HOLE_BY_KEY.get(wallKey);
              if (!h) continue;
              const [wx, wy] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
              ctx.save();
              ctx.fillStyle = '#2B2145';
              ctx.strokeStyle = '#A78BFA';
              ctx.lineWidth = Math.max(s * 0.12, 1.2);
              ctx.beginPath();
              for (let i = 0; i < 6; i++) {
                const a = (30 + i * 60) * DEG;
                const px = wx + Math.cos(a) * s * 0.72;
                const py = wy + Math.sin(a) * s * 0.72;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }

            if (p.arcaneState.decoy) {
              const h = HOLE_BY_KEY.get(p.arcaneState.decoy);
              if (h && p.boardState[h.index] === '.') {
                const [dx, dy] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
                ctx.save();
                ctx.fillStyle = rgba('#06B6D4', 0.28);
                ctx.strokeStyle = '#22D3EE';
                ctx.lineWidth = Math.max(s * 0.12, 1.1);
                ctx.setLineDash([s * 0.2, s * 0.14]);
                ctx.beginPath();
                ctx.arc(dx, dy, s * 0.56, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
              }
            }
          }

          if (p.blitzState && p.blitzState.stones.length > 0) {
            for (const stKey of p.blitzState.stones) {
              const h = HOLE_BY_KEY.get(stKey);
              if (!h || p.boardState[h.index] !== '.') continue;
              const [sx, sy] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
              const g = ctx.createRadialGradient(sx - s * 0.2, sy - s * 0.2, 0, sx, sy, s * 0.72);
              g.addColorStop(0, '#9490A8');
              g.addColorStop(0.55, '#4B465F');
              g.addColorStop(1, '#262238');
              ctx.fillStyle = g;
              ctx.strokeStyle = '#9490A8';
              ctx.lineWidth = Math.max(s * 0.08, 0.9);
              ctx.beginPath();
              for (let i = 0; i < 6; i++) {
                const a = (i * 60 + 15) * DEG;
                const rr = s * (i % 2 === 0 ? 0.62 : 0.52);
                const px = sx + Math.cos(a) * rr;
                const py = sy + Math.sin(a) * rr;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }

          // Active power targeting highlights
          if (p.activePowerTargeting) {
            const meta = ARCANE_POWER_META[p.activePowerTargeting];
            for (const hole of SORTED_HOLES) {
              const ch = p.boardState[hole.index];
              const owner: CornerId | null = ch >= '0' && ch <= '5' ? (Number(ch) as CornerId) : null;
              let ok = false;
              if (meta.targetType === 'enemy_piece' && owner !== null && owner !== p.currentCornerId) ok = true;
              else if (meta.targetType === 'own_piece' && owner === p.currentCornerId) ok = true;
              else if (meta.targetType === 'empty_hole' && owner === null && !p.arcaneState?.walls[hole.key]) ok = true;
              if (!ok) continue;
              const [px, py] = projectPoint(hole.q, hole.r, cx, cy, s, rotDeg);
              ctx.strokeStyle = meta.color;
              ctx.lineWidth = Math.max(s * 0.14, 1.3);
              ctx.beginPath();
              ctx.arc(px, py, holeRadius * 1.15 * pulse, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          // 5. Valid destination rings (solid on your turn, dashed segmented rings on off-turn strategy preview)
          if (!p.activePowerTargeting) {
            const previewSpin = p.animationsEnabled ? nowMs * 0.0005 : 0;
            for (const opt of p.legalMoves.values()) {
              const h = HOLE_BY_KEY.get(opt.toKey);
              if (!h) continue;
              const [dx, dy] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
              const isJumpMove = opt.isJump || opt.pathKeys.length > 2;
              const ringColor = isJumpMove ? p.theme.jumpHintColor : p.theme.stepHintColor;

              if (p.isPreviewSelection) {
                const ringR = holeRadius * 0.94;
                const circumference = 2 * Math.PI * ringR;
                const dashLen = circumference / 16;

                ctx.save();
                ctx.translate(dx, dy);

                // Subtle translucent wash inside the hole
                const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, holeRadius * 1.15);
                wash.addColorStop(0, rgba(ringColor, 0.22));
                wash.addColorStop(1, rgba(ringColor, 0));
                ctx.fillStyle = wash;
                ctx.beginPath();
                ctx.arc(0, 0, holeRadius * 1.15, 0, Math.PI * 2);
                ctx.fill();

                // Segmented dashed ring matching strategy preview style
                ctx.rotate(previewSpin);
                ctx.strokeStyle = rgba(ringColor, 0.88);
                ctx.lineWidth = Math.max(s * 0.16, 1.5);
                ctx.lineCap = 'butt';
                ctx.setLineDash([dashLen, dashLen]);
                ctx.beginPath();
                ctx.arc(0, 0, ringR, 0, Math.PI * 2);
                ctx.stroke();

                ctx.restore();
              } else {
                const glowR = marbleRadius * 1.38 * pulse;
                const rg = ctx.createRadialGradient(dx, dy, 0, dx, dy, glowR);
                rg.addColorStop(0, rgba(ringColor, 0.36));
                rg.addColorStop(1, rgba(ringColor, 0));
                ctx.fillStyle = rg;
                ctx.beginPath();
                ctx.arc(dx, dy, glowR, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = ringColor;
                ctx.lineWidth = Math.max(s * 0.15, 1.3);
                ctx.beginPath();
                ctx.arc(dx, dy, holeRadius * 0.92, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = rgba('#FFFFFF', 0.85);
                ctx.beginPath();
                ctx.arc(dx, dy, holeRadius * 0.30, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // 6. Static pieces (using board state synchronized with the active flight animation)
          for (const hole of SORTED_HOLES) {
            const ch = displayBoardState[hole.index];
            if (ch < '0' || ch > '5') continue;
            if (hiddenDestKey && hole.key === hiddenDestKey) continue;
            const owner = Number(ch) as CornerId;
            const [px, py] = projectPoint(hole.q, hole.r, cx, cy, s, rotDeg);
            const isSelected = p.selectedKey === hole.key;
            const subtleTurnGlow = !isSelected && owner === p.currentCornerId && !p.selectedKey;

            drawPiece(ctx, {
              cx: px,
              cy: isSelected ? py - s * 0.22 : py,
              radius: isSelected ? marbleRadius * 1.14 : marbleRadius,
              palette: PIECE_PALETTES[owner],
              style: p.resolvedPieceStyle,
              filigreeBright: p.isPreviewSelection && isSelected ? '#FFFFFF' : p.theme.filigreeBright,
              shadowX: isSelected ? px + s * 0.16 : px + marbleRadius * 0.18,
              shadowY: isSelected ? py + s * 0.36 : py + marbleRadius * 0.26,
              isSelected,
              subtleTurnGlow,
              pulse,
            });

            // Arcane status overlays (frozen / shield)
            if (p.arcaneState?.frozen[hole.key]) {
              ctx.save();
              ctx.fillStyle = rgba('#38BDF8', 0.28);
              ctx.strokeStyle = '#7DD3FC';
              ctx.lineWidth = Math.max(s * 0.11, 1.1);
              ctx.beginPath();
              ctx.arc(px, isSelected ? py - s * 0.22 : py, marbleRadius * 1.1, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            if (p.arcaneState?.shields[hole.key]) {
              ctx.save();
              ctx.strokeStyle = '#34D399';
              ctx.lineWidth = Math.max(s * 0.10, 1);
              ctx.setLineDash([s * 0.25, s * 0.14]);
              ctx.beginPath();
              ctx.arc(px, isSelected ? py - s * 0.22 : py, marbleRadius * 1.16, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }

          // 7. Landing ripples (intermediate hop touches + final destination burst)
          if (ripplesRef.current.length > 0) {
            const surviving: ActiveRipple[] = [];
            for (const rp of ripplesRef.current) {
              const elapsed = nowMs - rp.startMs;
              if (elapsed >= rp.durationMs) continue;
              surviving.push(rp);
              const t = Math.max(0, elapsed / rp.durationMs);
              const h = HOLE_BY_KEY.get(rp.key);
              if (h) {
                const [rx, ry] = projectPoint(h.q, h.r, cx, cy, s, rotDeg);
                ctx.strokeStyle = rgba(rp.highlight, (1 - t) * rp.alpha);
                ctx.lineWidth = Math.max(s * 0.16 * (1 - t * 0.55), 0.8);
                ctx.beginPath();
                ctx.arc(rx, ry, marbleRadius * (0.95 + t * rp.scale), 0, Math.PI * 2);
                ctx.stroke();
              }
            }
            ripplesRef.current = surviving;
          }

          // 8. Flying piece with live cumulative trail
          if (flightDraw) {
            if (flightDraw.trailPoints.length >= 2) {
              ctx.save();
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              flightDraw.trailPoints.forEach(([tx, ty], idx) => {
                if (idx === 0) ctx.moveTo(tx, ty);
                else ctx.lineTo(tx, ty);
              });
              ctx.strokeStyle = rgba(p.theme.filigreeBright, 0.26);
              ctx.lineWidth = Math.max(s * 0.42, 3);
              ctx.stroke();

              ctx.strokeStyle = rgba(p.theme.filigreeBright, 0.82);
              ctx.lineWidth = Math.max(s * 0.16, 1.4);
              ctx.setLineDash([s * 0.32, s * 0.22]);
              ctx.stroke();
              ctx.restore();
            }

            drawPiece(ctx, {
              cx: flightDraw.cx,
              cy: flightDraw.cy,
              radius: flightDraw.radius,
              palette: PIECE_PALETTES[flightDraw.cornerId],
              style: p.resolvedPieceStyle,
              filigreeBright: p.theme.filigreeBright,
              shadowX: flightDraw.shadowX,
              shadowY: flightDraw.shadowY,
            });
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const canInteractCanvas = interactive || canSelectPieces;

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!canInteractCanvas) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const minDim = Math.min(rect.width, rect.height);
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const s = (minDim * 0.435) / 12.6;
      const hitRadius = s * 0.92;
      const rotDeg = rotRef.current.current;

      let bestKey: string | null = null;
      let bestDist = hitRadius;
      for (const hole of SORTED_HOLES) {
        const [hx, hy] = projectPoint(hole.q, hole.r, cx, cy, s, rotDeg);
        const d = Math.hypot(px - hx, py - hy);
        if (d < bestDist) {
          bestDist = d;
          bestKey = hole.key;
        }
      }
      if (bestKey) onHoleClick(bestKey);
    },
    [canInteractCanvas, onHoleClick],
  );

  return (
    <div
      ref={containerRef}
      className="relative mx-auto w-full max-w-[620px] aspect-square select-none touch-manipulation"
    >
      <canvas
        ref={canvasRef}
        onPointerUp={handlePointerUp}
        className={`block w-full h-full ${canInteractCanvas ? 'cursor-pointer' : 'cursor-default'}`}
        aria-label="Tablero de Damas Arcanas"
      />
    </div>
  );
};
