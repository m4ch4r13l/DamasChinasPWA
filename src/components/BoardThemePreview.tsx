import React, { useEffect, useRef } from 'react';
import {
  buildStarPath,
  drawBoardPattern,
  drawCenterOrnament,
  drawRimDecoration,
} from '../game/boardDecorations';
import type { BoardThemeSpec } from '../game/boardThemes';
import { rgba } from '../game/colorUtils';

interface BoardThemePreviewProps {
  theme: BoardThemeSpec;
  size?: number;
}

export const BoardThemePreview: React.FC<BoardThemePreviewProps> = ({ theme, size = 56 }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const s = (size * 0.44) / 14.35;
    const plinthR = s * 14.35;

    // Extrusion shadow
    ctx.fillStyle = theme.plinthExtrusion;
    ctx.beginPath();
    ctx.arc(cx, cy + s * 0.55, plinthR, 0, Math.PI * 2);
    ctx.fill();

    // Circular plinth
    const pg = ctx.createLinearGradient(cx - plinthR, cy - plinthR, cx + plinthR, cy + plinthR);
    pg.addColorStop(0, theme.plinthTop);
    pg.addColorStop(0.5, theme.plinthMid);
    pg.addColorStop(1, theme.plinthBottom);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(cx, cy, plinthR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(theme.filigreeBright, 0.55);
    ctx.lineWidth = Math.max(s * 0.25, 0.9);
    ctx.beginPath();
    ctx.arc(cx, cy, plinthR - s * 0.2, 0, Math.PI * 2);
    ctx.stroke();

    // Rim decoration
    drawRimDecoration(ctx, theme, cx, cy, s, 0);

    // 6-point star rim
    buildStarPath(ctx, cx, cy, s * 13.6, s * 7.8, 0);
    ctx.fillStyle = theme.starRimMid;
    ctx.fill();

    // Inner playable surface with clipped pattern
    buildStarPath(ctx, cx, cy, s * 12.6, s * 7.2, 0);
    const sg = ctx.createRadialGradient(cx - 2 * s, cy - 2 * s, 0, cx, cy, 14 * s);
    sg.addColorStop(0, theme.surfaceLight);
    sg.addColorStop(0.55, theme.surfaceMid);
    sg.addColorStop(1, theme.surfaceDeep);
    ctx.fillStyle = sg;
    ctx.fill();

    ctx.save();
    buildStarPath(ctx, cx, cy, s * 12.6, s * 7.2, 0);
    ctx.clip();
    drawBoardPattern(ctx, theme, cx, cy, s, 0);
    ctx.restore();

    drawCenterOrnament(ctx, theme, cx, cy, s, 0);

    buildStarPath(ctx, cx, cy, s * 12.6, s * 7.2, 0);
    ctx.strokeStyle = rgba(theme.filigreeBright, 0.72);
    ctx.lineWidth = Math.max(s * 0.26, 0.9);
    ctx.stroke();
  }, [theme, size]);

  return <canvas ref={ref} className="block shrink-0" aria-hidden="true" />;
};
