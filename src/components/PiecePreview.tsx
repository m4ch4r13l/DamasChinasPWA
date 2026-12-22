import React, { useEffect, useRef } from 'react';
import { PIECE_PALETTES, drawPiece } from '../game/pieceRenderer';
import type { CornerId, PieceStyleId } from '../types/game';

interface PiecePreviewProps {
  styleId: PieceStyleId;
  cornerId?: CornerId;
  size?: number;
}

export const PiecePreview: React.FC<PiecePreviewProps> = ({
  styleId,
  cornerId = 1,
  size = 44,
}) => {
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

    drawPiece(ctx, {
      cx: size / 2,
      cy: size / 2,
      radius: size * 0.35,
      palette: PIECE_PALETTES[cornerId],
      style: styleId,
      filigreeBright: '#F3D5FF',
      shadowX: size / 2 + size * 0.05,
      shadowY: size / 2 + size * 0.08,
    });
  }, [styleId, cornerId, size]);

  return <canvas ref={ref} className="block shrink-0" aria-hidden="true" />;
};
