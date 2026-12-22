import React, { useEffect, useRef } from 'react';
import { getBoardTheme } from '../game/boardThemes';
import { rgba } from '../game/colorUtils';
import { PIECE_PALETTES } from '../game/pieceRenderer';
import type { BoardThemeId, CornerId } from '../types/game';

interface RoomLinesPreviewProps {
  boardTheme: BoardThemeId;
  activeCorners: CornerId[];
  hostCornerId: CornerId;
  onSelectCorner?: (corner: CornerId) => void;
}

const OPPOSITE_PAIRS: Array<[CornerId, CornerId]> = [
  [0, 3],
  [1, 4],
  [2, 5],
];

function cornerAngleRad(cornerId: CornerId, rotDeg = 0): number {
  return ((90 + cornerId * 60 + rotDeg) * Math.PI) / 180;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = ((90 + i * 30) * Math.PI) / 180;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export const RoomLinesPreview: React.FC<RoomLinesPreviewProps> = ({
  boardTheme,
  activeCorners,
  hostCornerId,
  onSelectCorner,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 240;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const theme = getBoardTheme(boardTheme);
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.405;
    const innerR = outerR * 0.575;
    const activeSet = new Set<CornerId>(activeCorners);

    // Subtle ambient glow behind the star
    const hostPal = PIECE_PALETTES[hostCornerId];
    const halo = ctx.createRadialGradient(cx, cy, innerR * 0.2, cx, cy, outerR * 1.18);
    halo.addColorStop(0, rgba(hostPal.primary, 0.2));
    halo.addColorStop(0.55, rgba(theme.filigreeAccent, 0.08));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Star drop shadow
    ctx.save();
    drawStar(ctx, cx, cy + 4, outerR * 1.01, innerR * 1.01);
    ctx.fillStyle = 'rgba(0,0,0,0.46)';
    ctx.fill();
    ctx.restore();

    // Star outer bevel rim
    const rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
    rimGrad.addColorStop(0, theme.starRimLight);
    rimGrad.addColorStop(0.5, theme.starRimMid);
    rimGrad.addColorStop(1, theme.starRimDark);
    drawStar(ctx, cx, cy, outerR, innerR);
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.strokeStyle = rgba(theme.filigreeBright, 0.42);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inner playable surface
    const sOuter = outerR * 0.935;
    const sInner = innerR * 0.935;
    const surfGrad = ctx.createRadialGradient(cx - 12, cy - 14, 6, cx, cy, sOuter * 1.1);
    surfGrad.addColorStop(0, theme.surfaceLight);
    surfGrad.addColorStop(0.6, theme.surfaceMid);
    surfGrad.addColorStop(1, theme.surfaceDeep);
    drawStar(ctx, cx, cy, sOuter, sInner);
    ctx.fillStyle = surfGrad;
    ctx.fill();

    // Subtle hexagon medallion
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = ((120 + i * 60) * Math.PI) / 180;
      const hx = cx + Math.cos(a) * sInner * 0.98;
      const hy = cy + Math.sin(a) * sInner * 0.98;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(theme.centerHexTint, 0.24);
    ctx.fill();
    ctx.strokeStyle = rgba(theme.filigreeAccent, 0.36);
    ctx.lineWidth = 1;
    ctx.stroke();

    // 6 triangular corner wedges
    const tipDist = sOuter * 0.99;
    const baseDist = sInner * 0.97;
    for (let i = 0; i < 6; i++) {
      const cId = i as CornerId;
      const pal = PIECE_PALETTES[cId];
      const isActive = activeSet.has(cId);
      const aTip = cornerAngleRad(cId);
      const aLeft = ((90 + i * 60 - 30) * Math.PI) / 180;
      const aRight = ((90 + i * 60 + 30) * Math.PI) / 180;
      const tx = cx + Math.cos(aTip) * tipDist;
      const ty = cy + Math.sin(aTip) * tipDist;
      const lx = cx + Math.cos(aLeft) * baseDist;
      const ly = cy + Math.sin(aLeft) * baseDist;
      const rx = cx + Math.cos(aRight) * baseDist;
      const ry = cy + Math.sin(aRight) * baseDist;

      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(lx, ly);
      ctx.lineTo(rx, ry);
      ctx.closePath();

      const wGrad = ctx.createRadialGradient(tx, ty, 2, tx, ty, sOuter * 0.56);
      wGrad.addColorStop(0, rgba(pal.primary, isActive ? 0.52 : 0.14));
      wGrad.addColorStop(1, rgba(pal.primary, isActive ? 0.14 : 0.03));
      ctx.fillStyle = wGrad;
      ctx.fill();
      ctx.strokeStyle = rgba(pal.primary, isActive ? 0.72 : 0.18);
      ctx.lineWidth = isActive ? 1.4 : 0.8;
      ctx.stroke();
    }

    // Active axis connecting lines
    const marbleDist = outerR * 0.89;
    if (activeCorners.length === 3) {
      // Draw connecting triangle for 3-player mode
      ctx.save();
      ctx.beginPath();
      activeCorners.forEach((cId, idx) => {
        const a = cornerAngleRad(cId);
        const px = cx + Math.cos(a) * marbleDist;
        const py = cy + Math.sin(a) * marbleDist;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.restore();
    } else {
      OPPOSITE_PAIRS.forEach(([cA, cB]) => {
        if (!activeSet.has(cA) || !activeSet.has(cB)) return;
        const a1 = cornerAngleRad(cA);
        const a2 = cornerAngleRad(cB);
        const x1 = cx + Math.cos(a1) * marbleDist;
        const y1 = cy + Math.sin(a1) * marbleDist;
        const x2 = cx + Math.cos(a2) * marbleDist;
        const y2 = cy + Math.sin(a2) * marbleDist;
        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, PIECE_PALETTES[cA].highlight);
        grad.addColorStop(0.5, 'rgba(255,255,255,0.65)');
        grad.addColorStop(1, PIECE_PALETTES[cB].highlight);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(hostPal.highlight, 0.28);
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      });
    }

    // Center hub ring
    ctx.beginPath();
    ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0D1321';
    ctx.fill();
    ctx.strokeStyle = rgba(hostPal.highlight, 0.65);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = hostPal.highlight;
    ctx.fill();

    // Draw corner marbles
    for (let i = 0; i < 6; i++) {
      const cId = i as CornerId;
      const pal = PIECE_PALETTES[cId];
      const isActive = activeSet.has(cId);
      const isHost = cId === hostCornerId;
      const a = cornerAngleRad(cId);
      const mx = cx + Math.cos(a) * marbleDist;
      const my = cy + Math.sin(a) * marbleDist;
      const r = isHost ? 14 : isActive ? 11.5 : 6.5;

      if (isHost) {
        // Outer luminous ring marking "Tú"
        const glow = ctx.createRadialGradient(mx, my, r * 0.6, mx, my, r * 1.9);
        glow.addColorStop(0, rgba(pal.highlight, 0.68));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my, r * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(mx, my, r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = '#60A5FA';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Drop shadow
      ctx.beginPath();
      ctx.arc(mx + 1, my + 2.5, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();

      // Glossy sphere
      const mGrad = ctx.createRadialGradient(mx - r * 0.3, my - r * 0.32, r * 0.1, mx, my, r * 1.25);
      if (isActive) {
        mGrad.addColorStop(0, pal.highlight);
        mGrad.addColorStop(0.55, pal.primary);
        mGrad.addColorStop(1, pal.deep);
      } else {
        mGrad.addColorStop(0, rgba(pal.highlight, 0.4));
        mGrad.addColorStop(0.6, rgba(pal.primary, 0.32));
        mGrad.addColorStop(1, rgba(pal.deep, 0.45));
      }
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fillStyle = mGrad;
      ctx.fill();

      if (isActive) {
        // Specular highlight
        ctx.beginPath();
        ctx.arc(mx - r * 0.32, my - r * 0.32, r * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fill();
      }
    }
  }, [boardTheme, activeCorners, hostCornerId]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectCorner) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const marbleDist = rect.width * 0.405 * 0.89;

    let closest: CornerId | null = null;
    let bestDist = 28;
    for (const cId of activeCorners) {
      const a = cornerAngleRad(cId);
      const mx = cx + Math.cos(a) * marbleDist;
      const my = cy + Math.sin(a) * marbleDist;
      const dist = Math.hypot(x - mx, y - my);
      if (dist < bestDist) {
        bestDist = dist;
        closest = cId;
      }
    }
    if (closest !== null) {
      onSelectCorner(closest);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleCanvasClick}
      className="mx-auto block h-[220px] w-[220px] sm:h-[240px] sm:w-[240px] cursor-pointer select-none"
      aria-label="Vista previa de líneas y colores de la sala"
    />
  );
};
