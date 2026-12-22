import type { CornerId, PieceStyleId } from '../types/game';
import { lerpColor, rgba } from './colorUtils';

const DEG = Math.PI / 180;

export type PieceCategory = 'Clásicos y Fantasía' | 'Girly y Floral';

export interface PieceStyleMeta {
  id: PieceStyleId;
  label: string;
  category: PieceCategory;
}

export const PIECE_CATEGORIES: PieceCategory[] = [
  'Clásicos y Fantasía',
  'Girly y Floral',
];

export const PIECE_STYLE_SPECS: PieceStyleMeta[] = [
  // Clásicos y Fantasía (11)
  { id: 'cat_eye', label: 'Canicas', category: 'Clásicos y Fantasía' },
  { id: 'faceted_gem', label: 'Gemas', category: 'Clásicos y Fantasía' },
  { id: 'royal_pawn', label: 'Coronas', category: 'Clásicos y Fantasía' },
  { id: 'cosmic_orb', label: 'Neón', category: 'Clásicos y Fantasía' },
  { id: 'pearl', label: 'Perlas', category: 'Clásicos y Fantasía' },
  { id: 'medallion', label: 'Medallones', category: 'Clásicos y Fantasía' },
  { id: 'rune', label: 'Runas', category: 'Clásicos y Fantasía' },
  { id: 'pyramid', label: 'Pirámides', category: 'Clásicos y Fantasía' },
  { id: 'planet', label: 'Planetas', category: 'Clásicos y Fantasía' },
  { id: 'dewdrop', label: 'Gotas', category: 'Clásicos y Fantasía' },
  { id: 'gear', label: 'Engranajes', category: 'Clásicos y Fantasía' },
  // Girly y Floral (4)
  { id: 'flower', label: 'Flores', category: 'Girly y Floral' },
  { id: 'heart', label: 'Corazones', category: 'Girly y Floral' },
  { id: 'butterfly', label: 'Mariposas', category: 'Girly y Floral' },
  { id: 'bow', label: 'Moños', category: 'Girly y Floral' },
];

export interface CornerPiecePalette {
  primary: string;
  highlight: string;
  deep: string;
}

export const PIECE_PALETTES: Record<CornerId, CornerPiecePalette> = {
  0: { primary: '#E0313F', highlight: '#FF969D', deep: '#780B14' }, // BOTTOM Rojo
  1: { primary: '#924AE0', highlight: '#DAB0FF', deep: '#441678' }, // BOTTOM_LEFT Violeta
  2: { primary: '#1FA366', highlight: '#8BF3BF', deep: '#0A4F30' }, // TOP_LEFT Verde
  3: { primary: '#2476E8', highlight: '#91C8FF', deep: '#0C387A' }, // TOP Azul
  4: { primary: '#EDA216', highlight: '#FFE294', deep: '#875203' }, // TOP_RIGHT Ámbar
  5: { primary: '#16ABB8', highlight: '#8EF2FA', deep: '#08545C' }, // BOTTOM_RIGHT Turquesa
};

const VALID_PIECE_IDS = new Set<string>(PIECE_STYLE_SPECS.map((s) => s.id));

const LEGACY_PIECE_MAP: Record<string, PieceStyleId> = {
  crystal: 'faceted_gem',
  obsidian: 'cosmic_orb',
  minimal: 'cat_eye',
};

export function resolvePieceStyleId(raw: string | undefined | null): PieceStyleId {
  if (!raw) return 'cat_eye';
  if (VALID_PIECE_IDS.has(raw)) return raw as PieceStyleId;
  if (LEGACY_PIECE_MAP[raw]) return LEGACY_PIECE_MAP[raw];
  return 'cat_eye';
}

export interface DrawPieceOptions {
  cx: number;
  cy: number;
  radius: number;
  palette: CornerPiecePalette;
  style: PieceStyleId;
  filigreeBright?: string;
  shadowX?: number;
  shadowY?: number;
  isSelected?: boolean;
  subtleTurnGlow?: boolean;
  pulse?: number;
  skipShadow?: boolean;
}

export function drawPiece(ctx: CanvasRenderingContext2D, opts: DrawPieceOptions): void {
  const {
    cx,
    cy,
    radius: r,
    palette,
    style: rawStyle,
    filigreeBright = '#F3D5FF',
    shadowX = cx + r * 0.18,
    shadowY = cy + r * 0.26,
    isSelected = false,
    subtleTurnGlow = false,
    pulse = 1,
    skipShadow = false,
  } = opts;

  const style = resolvePieceStyleId(rawStyle);
  const { primary, highlight, deep } = palette;

  // Selection halo / turn glow
  if (isSelected) {
    const haloR = r * 1.75 * pulse;
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
    halo.addColorStop(0, rgba(filigreeBright, 0.58));
    halo.addColorStop(1, rgba(filigreeBright, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = filigreeBright;
    ctx.lineWidth = Math.max(r * 0.20, 1.6);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.24, 0, Math.PI * 2);
    ctx.stroke();
  } else if (subtleTurnGlow) {
    ctx.strokeStyle = rgba(filigreeBright, 0.34);
    ctx.lineWidth = Math.max(r * 0.11, 1.1);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Contact shadow & caustic bounce
  if (!skipShadow) {
    ctx.fillStyle = `rgba(0,0,0,${style === 'dewdrop' ? 0.24 : 0.50})`;
    ctx.beginPath();
    ctx.arc(shadowX, shadowY, r * 1.02, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(primary, style === 'dewdrop' ? 0.16 : 0.22);
    ctx.beginPath();
    ctx.arc(shadowX + 0.10 * r, shadowY + 0.12 * r, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Piece body by style
  ctx.save();
  switch (style) {
    case 'cat_eye': {
      const gx = cx - 0.30 * r;
      const gy = cy - 0.32 * r;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.38 * r);
      g.addColorStop(0, highlight);
      g.addColorStop(0.45, primary);
      g.addColorStop(1, deep);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Cat eye arc 15..145 deg
      ctx.strokeStyle = rgba(highlight, 0.40);
      ctx.lineWidth = Math.max(0.20 * r, 1.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 0.62 * r, 15 * DEG, 145 * DEG);
      ctx.stroke();

      // Caustic bottom bounce
      const cgx = cx + 0.26 * r;
      const cgy = cy + 0.36 * r;
      const cg = ctx.createRadialGradient(cgx, cgy, 0, cgx, cgy, 0.62 * r);
      cg.addColorStop(0, rgba(highlight, 0.60));
      cg.addColorStop(1, rgba(highlight, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
      ctx.fill();

      // Rim
      ctx.strokeStyle = rgba(deep, 0.55);
      ctx.lineWidth = Math.max(0.08 * r, 0.7);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.98 * r, 0, Math.PI * 2);
      ctx.stroke();

      // Specular dots
      ctx.fillStyle = rgba('#FFFFFF', 0.90);
      ctx.beginPath();
      ctx.arc(cx - 0.32 * r, cy - 0.34 * r, 0.24 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba('#FFFFFF', 0.52);
      ctx.beginPath();
      ctx.arc(cx - 0.10 * r, cy - 0.52 * r, 0.10 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'faceted_gem': {
      const outer = 1.03 * r;
      const inner = 0.56 * r;
      const outerV: Array<[number, number]> = [];
      const innerV: Array<[number, number]> = [];
      for (let i = 0; i < 6; i++) {
        const a = (-90 + i * 60) * DEG;
        outerV.push([cx + Math.cos(a) * outer, cy + Math.sin(a) * outer]);
        innerV.push([cx + Math.cos(a) * inner, cy + Math.sin(a) * inner]);
      }
      const facetColors = [
        highlight,
        primary,
        deep,
        rgba(deep, 0.95),
        primary,
        rgba(highlight, 0.88),
      ];
      for (let i = 0; i < 6; i++) {
        const next = (i + 1) % 6;
        ctx.fillStyle = facetColors[i];
        ctx.beginPath();
        ctx.moveTo(outerV[i][0], outerV[i][1]);
        ctx.lineTo(outerV[next][0], outerV[next][1]);
        ctx.lineTo(innerV[next][0], innerV[next][1]);
        ctx.lineTo(innerV[i][0], innerV[i][1]);
        ctx.closePath();
        ctx.fill();
      }
      // Center table
      const tg = ctx.createLinearGradient(
        innerV[5][0],
        innerV[5][1],
        innerV[2][0],
        innerV[2][1],
      );
      tg.addColorStop(0, rgba('#FFFFFF', 0.65));
      tg.addColorStop(0.5, highlight);
      tg.addColorStop(1, primary);
      ctx.fillStyle = tg;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(innerV[i][0], innerV[i][1]);
        else ctx.lineTo(innerV[i][0], innerV[i][1]);
      }
      ctx.closePath();
      ctx.fill();

      // Outer border
      ctx.strokeStyle = rgba(filigreeBright, 0.78);
      ctx.lineWidth = Math.max(0.11 * r, 0.9);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(outerV[i][0], outerV[i][1]);
        else ctx.lineTo(outerV[i][0], outerV[i][1]);
      }
      ctx.closePath();
      ctx.stroke();

      // Inner border
      ctx.strokeStyle = rgba('#FFFFFF', 0.55);
      ctx.lineWidth = Math.max(0.06 * r, 0.6);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        if (i === 0) ctx.moveTo(innerV[i][0], innerV[i][1]);
        else ctx.lineTo(innerV[i][0], innerV[i][1]);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = rgba('#FFFFFF', 0.92);
      ctx.beginPath();
      ctx.arc(innerV[5][0], innerV[5][1], 0.16 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'royal_pawn': {
      const og = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      og.addColorStop(0, filigreeBright);
      og.addColorStop(0.5, '#8C6226');
      og.addColorStop(1, filigreeBright);
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.02 * r, 0, Math.PI * 2);
      ctx.fill();

      const dg = ctx.createRadialGradient(
        cx - 0.22 * r,
        cy - 0.24 * r,
        0,
        cx - 0.22 * r,
        cy - 0.24 * r,
        1.15 * r,
      );
      dg.addColorStop(0, highlight);
      dg.addColorStop(0.5, primary);
      dg.addColorStop(1, deep);
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.87 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(filigreeBright, 0.65);
      ctx.lineWidth = Math.max(0.08 * r, 0.7);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.64 * r, 0, Math.PI * 2);
      ctx.stroke();

      // 6-point crown star
      ctx.fillStyle = filigreeBright;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (-90 + i * 30) * DEG;
        const rr = i % 2 === 0 ? 0.44 * r : 0.20 * r;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgba('#FFFFFF', 0.72);
      ctx.beginPath();
      ctx.arc(cx - 0.05 * r, cy - 0.05 * r, 0.11 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cosmic_orb': {
      const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1.25 * r);
      hg.addColorStop(0, rgba(highlight, 0.65));
      hg.addColorStop(0.55, rgba(primary, 0.30));
      hg.addColorStop(1, rgba(primary, 0));
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.25 * r, 0, Math.PI * 2);
      ctx.fill();

      const og = ctx.createRadialGradient(
        cx - 0.22 * r,
        cy - 0.22 * r,
        0,
        cx - 0.22 * r,
        cy - 0.22 * r,
        1.15 * r,
      );
      og.addColorStop(0, '#282B36');
      og.addColorStop(0.55, '#10131A');
      og.addColorStop(1, '#06070B');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.96 * r, 0, Math.PI * 2);
      ctx.fill();

      // Double neon ring
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(0.22 * r, 1.4);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.80 * r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = highlight;
      ctx.lineWidth = Math.max(0.09 * r, 0.8);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.80 * r, 0, Math.PI * 2);
      ctx.stroke();

      // Core glow
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 0.42 * r);
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.45, highlight);
      cg.addColorStop(1, rgba(highlight, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.42 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'pearl': {
      const gx = cx - 0.28 * r;
      const gy = cy - 0.30 * r;
      const pg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.38 * r);
      pg.addColorStop(0, '#FFFFFF');
      pg.addColorStop(0.32, lerpColor('#FFFFFF', highlight, 0.30));
      pg.addColorStop(0.68, lerpColor(highlight, primary, 0.45));
      pg.addColorStop(1, lerpColor(primary, deep, 0.60));
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.99 * r, 0, Math.PI * 2);
      ctx.fill();

      // Iridescent arc 10..165 deg
      let arcStroke: string | CanvasGradient;
      if (typeof ctx.createConicGradient === 'function') {
        const conic = ctx.createConicGradient(0, cx, cy);
        conic.addColorStop(0, rgba('#FFD6EC', 0.65));
        conic.addColorStop(0.33, rgba('#C4F5FF', 0.65));
        conic.addColorStop(0.66, rgba('#FFF3C4', 0.55));
        conic.addColorStop(1, rgba(highlight, 0.70));
        arcStroke = conic;
      } else {
        const lg = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
        lg.addColorStop(0, rgba('#FFD6EC', 0.65));
        lg.addColorStop(0.5, rgba('#C4F5FF', 0.65));
        lg.addColorStop(1, rgba('#FFF3C4', 0.55));
        arcStroke = lg;
      }
      ctx.strokeStyle = arcStroke;
      ctx.lineWidth = Math.max(0.14 * r, 1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 0.84 * r, 10 * DEG, 165 * DEG);
      ctx.stroke();

      ctx.strokeStyle = rgba(primary, 0.75);
      ctx.lineWidth = Math.max(0.10 * r, 0.8);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.97 * r, 0, Math.PI * 2);
      ctx.stroke();

      const wg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 0.44 * r);
      wg.addColorStop(0, rgba('#FFFFFF', 0.95));
      wg.addColorStop(0.5, rgba('#FFFFFF', 0.30));
      wg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(gx, gy, 0.44 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'medallion': {
      const dg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      dg.addColorStop(0, lerpColor(highlight, '#FFFFFF', 0.45));
      dg.addColorStop(0.5, primary);
      dg.addColorStop(1, deep);
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.01 * r, 0, Math.PI * 2);
      ctx.fill();

      const ig = ctx.createRadialGradient(
        cx + 0.14 * r,
        cy + 0.14 * r,
        0,
        cx + 0.14 * r,
        cy + 0.14 * r,
        1.05 * r,
      );
      ig.addColorStop(0, primary);
      ig.addColorStop(1, deep);
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.80 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(filigreeBright, 0.72);
      ctx.lineWidth = Math.max(0.08 * r, 0.7);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.80 * r, 0, Math.PI * 2);
      ctx.stroke();

      const emblem = lerpColor(highlight, '#FFFFFF', 0.55);
      ctx.strokeStyle = emblem;
      ctx.lineWidth = Math.max(0.09 * r, 0.8);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 0.48 * r);
      ctx.lineTo(cx + 0.36 * r, cy);
      ctx.lineTo(cx, cy + 0.48 * r);
      ctx.lineTo(cx - 0.36 * r, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = (45 + i * 90) * DEG;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 0.30 * r, cy + Math.sin(a) * 0.30 * r);
        ctx.lineTo(cx + Math.cos(a) * 0.56 * r, cy + Math.sin(a) * 0.56 * r);
        ctx.stroke();
      }

      ctx.fillStyle = rgba('#FFFFFF', 0.90);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.12 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'rune': {
      const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1.24 * r);
      aura.addColorStop(0, rgba(primary, 0.55));
      aura.addColorStop(1, rgba(primary, 0));
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.24 * r, 0, Math.PI * 2);
      ctx.fill();

      const rx = (1.76 * r) / 2;
      const ry = (2.02 * r) / 2;
      const sg = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      sg.addColorStop(0, '#3A3F4B');
      sg.addColorStop(0.5, '#1E222B');
      sg.addColorStop(1, '#0E1016');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(primary, 0.88);
      ctx.lineWidth = Math.max(0.12 * r, 0.9);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();

      const traceGlyph = () => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 0.62 * r);
        ctx.lineTo(cx, cy + 0.62 * r);
        ctx.moveTo(cx, cy - 0.52 * r);
        ctx.lineTo(cx + 0.38 * r, cy - 0.14 * r);
        ctx.lineTo(cx, cy + 0.14 * r);
        ctx.moveTo(cx, cy - 0.18 * r);
        ctx.lineTo(cx - 0.36 * r, cy + 0.18 * r);
        ctx.lineTo(cx, cy + 0.46 * r);
        ctx.stroke();
      };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = rgba(primary, 0.65);
      ctx.lineWidth = Math.max(0.24 * r, 1.5);
      traceGlyph();

      ctx.strokeStyle = lerpColor(highlight, '#FFFFFF', 0.45);
      ctx.lineWidth = Math.max(0.11 * r, 0.9);
      traceGlyph();
      break;
    }

    case 'pyramid': {
      const R = 1.04 * r;
      const apexX = cx - 0.08 * r;
      const apexY = cy - 0.08 * r;
      const top: [number, number] = [cx, cy - R];
      const right: [number, number] = [cx + R, cy];
      const bottom: [number, number] = [cx, cy + R];
      const left: [number, number] = [cx - R, cy];

      const faces: Array<[[number, number], [number, number], string]> = [
        [left, top, lerpColor(highlight, '#FFFFFF', 0.35)],
        [top, right, highlight],
        [right, bottom, deep],
        [bottom, left, primary],
      ];
      for (const [p1, p2, col] of faces) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = rgba(deep, 0.72);
      ctx.lineWidth = Math.max(0.09 * r, 0.8);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.lineTo(right[0], right[1]);
      ctx.lineTo(bottom[0], bottom[1]);
      ctx.lineTo(left[0], left[1]);
      ctx.closePath();
      ctx.stroke();

      ctx.lineWidth = Math.max(0.07 * r, 0.65);
      ctx.strokeStyle = rgba('#FFFFFF', 0.62);
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(top[0], top[1]);
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(left[0], left[1]);
      ctx.stroke();

      ctx.strokeStyle = rgba(highlight, 0.55);
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(right[0], right[1]);
      ctx.stroke();

      ctx.strokeStyle = rgba(deep, 0.55);
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(bottom[0], bottom[1]);
      ctx.stroke();

      ctx.fillStyle = rgba('#FFFFFF', 0.96);
      ctx.beginPath();
      ctx.arc(apexX, apexY, 0.16 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'planet': {
      ctx.translate(cx, cy);
      ctx.rotate(-24 * DEG);
      const ringRx = (2.26 * r) / 2;
      const ringRy = (0.76 * r) / 2;
      const pR = 0.78 * r;

      // Back half of ring (180..360)
      ctx.strokeStyle = rgba(highlight, 0.58);
      ctx.lineWidth = Math.max(0.17 * r, 1.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, ringRx, ringRy, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Planet sphere
      const pg = ctx.createRadialGradient(-0.30 * pR, -0.30 * pR, 0, -0.30 * pR, -0.30 * pR, 1.3 * pR);
      pg.addColorStop(0, highlight);
      pg.addColorStop(0.5, primary);
      pg.addColorStop(1, deep);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, pR, 0, Math.PI * 2);
      ctx.fill();

      // Atmospheric bands clipped to sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, pR, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = rgba('#FFFFFF', 0.28);
      ctx.fillRect(-pR, -0.34 * pR, pR * 2, 0.20 * pR);
      ctx.fillStyle = rgba(deep, 0.38);
      ctx.fillRect(-pR, 0.16 * pR, pR * 2, 0.22 * pR);
      ctx.restore();

      // Front half of ring (0..180)
      const rg = ctx.createLinearGradient(-ringRx, 0, ringRx, 0);
      rg.addColorStop(0, primary);
      rg.addColorStop(0.5, '#FFFFFF');
      rg.addColorStop(1, highlight);
      ctx.strokeStyle = rg;
      ctx.lineWidth = Math.max(0.18 * r, 1.2);
      ctx.beginPath();
      ctx.ellipse(0, 0, ringRx, ringRy, 0, 0, Math.PI);
      ctx.stroke();

      ctx.fillStyle = rgba('#FFFFFF', 0.88);
      ctx.beginPath();
      ctx.arc(-0.32 * pR, -0.34 * pR, 0.20 * pR, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'dewdrop': {
      const gx = cx - 0.15 * r;
      const gy = cy - 0.15 * r;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.15 * r);
      g.addColorStop(0, rgba('#FFFFFF', 0.26));
      g.addColorStop(0.55, rgba(primary, 0.42));
      g.addColorStop(1, rgba(deep, 0.68));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.98 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(highlight, 0.88);
      ctx.lineWidth = Math.max(0.18 * r, 1.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, 0.72 * r, 22 * DEG, 158 * DEG);
      ctx.stroke();

      ctx.strokeStyle = rgba(primary, 0.95);
      ctx.lineWidth = Math.max(0.14 * r, 1);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.96 * r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(highlight, 0.75);
      ctx.lineWidth = Math.max(0.05 * r, 0.6);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.90 * r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = rgba('#FFFFFF', 0.96);
      ctx.beginPath();
      ctx.arc(cx - 0.34 * r, cy - 0.34 * r, 0.24 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba('#FFFFFF', 0.75);
      ctx.beginPath();
      ctx.arc(cx - 0.12 * r, cy - 0.54 * r, 0.10 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'gear': {
      const teeth = 8;
      const step = (Math.PI * 2) / teeth;
      const outer = 1.05 * r;
      const inner = 0.80 * r;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const base = i * step;
        const a1 = base - 0.22 * step;
        const a2 = base - 0.14 * step;
        const a3 = base + 0.14 * step;
        const a4 = base + 0.22 * step;
        if (i === 0) ctx.moveTo(cx + Math.cos(a1) * inner, cy + Math.sin(a1) * inner);
        else ctx.lineTo(cx + Math.cos(a1) * inner, cy + Math.sin(a1) * inner);
        ctx.lineTo(cx + Math.cos(a2) * outer, cy + Math.sin(a2) * outer);
        ctx.lineTo(cx + Math.cos(a3) * outer, cy + Math.sin(a3) * outer);
        ctx.lineTo(cx + Math.cos(a4) * inner, cy + Math.sin(a4) * inner);
      }
      ctx.closePath();

      const gg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      gg.addColorStop(0, highlight);
      gg.addColorStop(0.5, primary);
      gg.addColorStop(1, deep);
      ctx.fillStyle = gg;
      ctx.fill();

      ctx.strokeStyle = rgba(deep, 0.72);
      ctx.lineWidth = Math.max(0.08 * r, 0.7);
      ctx.stroke();

      ctx.fillStyle = rgba(deep, 0.55);
      ctx.beginPath();
      ctx.arc(cx, cy, 0.56 * r, 0, Math.PI * 2);
      ctx.fill();

      const mg = ctx.createLinearGradient(cx - 0.42 * r, cy - 0.42 * r, cx + 0.42 * r, cy + 0.42 * r);
      mg.addColorStop(0, '#F8FAFC');
      mg.addColorStop(0.5, '#B4C0D0');
      mg.addColorStop(1, '#475569');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.42 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(cx, cy, 0.16 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'flower': {
      const petalR = 0.52 * r;
      const dist = 0.48 * r;
      const lightPetal = lerpColor(highlight, '#FFFFFF', 0.35);
      for (let i = 0; i < 5; i++) {
        const a = (-90 + i * 72) * DEG;
        const px = cx + Math.cos(a) * dist;
        const py = cy + Math.sin(a) * dist;
        const pg = ctx.createRadialGradient(
          px - 0.25 * petalR,
          py - 0.25 * petalR,
          0,
          px - 0.25 * petalR,
          py - 0.25 * petalR,
          1.35 * petalR,
        );
        pg.addColorStop(0, lightPetal);
        pg.addColorStop(0.5, primary);
        pg.addColorStop(1, deep);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, petalR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rgba(deep, 0.40);
        ctx.lineWidth = Math.max(0.06 * r, 0.55);
        ctx.stroke();
      }

      // Golden center pearl
      ctx.fillStyle = '#9A6B16';
      ctx.beginPath();
      ctx.arc(cx, cy, 0.34 * r, 0, Math.PI * 2);
      ctx.fill();

      const cg = ctx.createRadialGradient(cx - 0.08 * r, cy - 0.08 * r, 0, cx, cy, 0.32 * r);
      cg.addColorStop(0, '#FFFBEB');
      cg.addColorStop(0.55, '#FFE082');
      cg.addColorStop(1, '#D99B26');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.30 * r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba('#FFFFFF', 0.90);
      ctx.beginPath();
      ctx.arc(cx - 0.09 * r, cy - 0.09 * r, 0.09 * r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'heart': {
      const R = 1.04 * r;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 0.32 * R);
      ctx.bezierCurveTo(
        cx - 1.06 * R,
        cy - 0.98 * R,
        cx - 1.18 * R,
        cy + 0.26 * R,
        cx,
        cy + 0.94 * R,
      );
      ctx.bezierCurveTo(
        cx + 1.18 * R,
        cy + 0.26 * R,
        cx + 1.06 * R,
        cy - 0.98 * R,
        cx,
        cy - 0.32 * R,
      );
      ctx.closePath();

      const gx = cx - 0.28 * R;
      const gy = cy - 0.36 * R;
      const hg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.50 * R);
      hg.addColorStop(0, lerpColor(highlight, '#FFFFFF', 0.30));
      hg.addColorStop(0.45, primary);
      hg.addColorStop(1, deep);
      ctx.fillStyle = hg;
      ctx.fill();

      ctx.strokeStyle = rgba(deep, 0.65);
      ctx.lineWidth = Math.max(0.09 * r, 0.75);
      ctx.stroke();

      // Specular arc on upper-left lobe
      ctx.strokeStyle = rgba('#FFFFFF', 0.88);
      ctx.lineWidth = Math.max(0.11 * r, 0.9);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx - 0.36 * R, cy - 0.24 * R, 0.28 * R, 205 * DEG, 283 * DEG);
      ctx.stroke();

      ctx.fillStyle = rgba('#FFFFFF', 0.72);
      ctx.beginPath();
      ctx.arc(cx + 0.34 * R, cy - 0.36 * R, 0.10 * R, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'butterfly': {
      const R = 1.06 * r;
      const wingLight = lerpColor(highlight, '#FFFFFF', 0.28);
      const wingRim = lerpColor(highlight, '#FFFFFF', 0.55);

      for (const dir of [-1, 1]) {
        const wg = ctx.createRadialGradient(
          cx + dir * 0.25 * R,
          cy - 0.20 * R,
          0,
          cx + dir * 0.25 * R,
          cy - 0.20 * R,
          1.2 * R,
        );
        wg.addColorStop(0, wingLight);
        wg.addColorStop(0.55, primary);
        wg.addColorStop(1, deep);

        // Upper wing
        ctx.beginPath();
        ctx.moveTo(cx, cy - 0.10 * R);
        ctx.bezierCurveTo(
          cx + dir * 0.45 * R,
          cy - 1.05 * R,
          cx + dir * 1.18 * R,
          cy - 0.68 * R,
          cx + dir * 0.86 * R,
          cy + 0.04 * R,
        );
        ctx.bezierCurveTo(
          cx + dir * 0.52 * R,
          cy + 0.16 * R,
          cx + dir * 0.22 * R,
          cy + 0.08 * R,
          cx,
          cy + 0.05 * R,
        );
        ctx.closePath();
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.strokeStyle = wingRim;
        ctx.lineWidth = Math.max(0.06 * r, 0.6);
        ctx.stroke();

        // Lower wing
        ctx.beginPath();
        ctx.moveTo(cx, cy + 0.06 * R);
        ctx.bezierCurveTo(
          cx + dir * 0.84 * R,
          cy + 0.08 * R,
          cx + dir * 0.78 * R,
          cy + 0.95 * R,
          cx + dir * 0.24 * R,
          cy + 0.82 * R,
        );
        ctx.bezierCurveTo(
          cx + dir * 0.08 * R,
          cy + 0.62 * R,
          cx + dir * 0.04 * R,
          cy + 0.34 * R,
          cx,
          cy + 0.06 * R,
        );
        ctx.closePath();
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.strokeStyle = wingRim;
        ctx.stroke();

        // Wing highlight dot
        ctx.fillStyle = rgba('#FFFFFF', 0.78);
        ctx.beginPath();
        ctx.arc(cx + dir * 0.56 * R, cy - 0.32 * R, 0.14 * R, 0, Math.PI * 2);
        ctx.fill();
      }

      // Antennae
      ctx.strokeStyle = '#1F1721';
      ctx.lineWidth = Math.max(0.07 * r, 0.65);
      ctx.lineCap = 'round';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 0.04 * r, cy - 0.42 * r);
        ctx.lineTo(cx + dir * 0.24 * r, cy - 0.76 * r);
        ctx.stroke();
      }

      // Body
      ctx.fillStyle = '#1F1721';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 0.07 * r, 0.11 * r, 0.51 * r, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bow': {
      const R = 1.04 * r;
      const knotX = cx;
      const knotY = cy - 0.10 * R;

      // Bottom ribbons
      const rg = ctx.createLinearGradient(cx, knotY, cx, knotY + 0.96 * R);
      rg.addColorStop(0, primary);
      rg.addColorStop(1, deep);
      ctx.fillStyle = rg;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(knotX + dir * 0.12 * R, knotY + 0.14 * R);
        ctx.lineTo(knotX + dir * 0.58 * R, knotY + 0.88 * R);
        ctx.lineTo(knotX + dir * 0.26 * R, knotY + 0.74 * R);
        ctx.lineTo(knotX + dir * 0.10 * R, knotY + 0.96 * R);
        ctx.lineTo(knotX, knotY + 0.22 * R);
        ctx.closePath();
        ctx.fill();
      }

      // Puffy loops
      const loopLight = lerpColor(highlight, '#FFFFFF', 0.32);
      for (const dir of [-1, 1]) {
        const lg = ctx.createRadialGradient(
          knotX + dir * 0.35 * R,
          knotY - 0.20 * R,
          0,
          knotX + dir * 0.35 * R,
          knotY - 0.20 * R,
          1.15 * R,
        );
        lg.addColorStop(0, loopLight);
        lg.addColorStop(0.55, primary);
        lg.addColorStop(1, deep);
        ctx.beginPath();
        ctx.moveTo(knotX, knotY);
        ctx.bezierCurveTo(
          knotX + dir * 0.62 * R,
          knotY - 0.88 * R,
          knotX + dir * 1.18 * R,
          knotY - 0.42 * R,
          knotX + dir * 0.96 * R,
          knotY + 0.16 * R,
        );
        ctx.bezierCurveTo(
          knotX + dir * 0.78 * R,
          knotY + 0.54 * R,
          knotX + dir * 0.30 * R,
          knotY + 0.28 * R,
          knotX,
          knotY + 0.10 * R,
        );
        ctx.closePath();
        ctx.fillStyle = lg;
        ctx.fill();

        // Inner crease
        ctx.strokeStyle = rgba(deep, 0.42);
        ctx.lineWidth = Math.max(0.08 * r, 0.7);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(knotX + dir * 0.18 * R, knotY + 0.02 * R);
        ctx.quadraticCurveTo(
          knotX + dir * 0.44 * R,
          knotY - 0.05 * R,
          knotX + dir * 0.62 * R,
          knotY - 0.02 * R,
        );
        ctx.stroke();
      }

      // Center knot
      const kg = ctx.createRadialGradient(
        knotX - 0.08 * R,
        knotY - 0.06 * R,
        0,
        knotX,
        knotY + 0.04 * R,
        0.34 * R,
      );
      kg.addColorStop(0, rgba('#FFFFFF', 0.85));
      kg.addColorStop(0.35, highlight);
      kg.addColorStop(0.7, primary);
      kg.addColorStop(1, deep);
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(knotX, knotY + 0.04 * R, 0.32 * R, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(deep, 0.65);
      ctx.lineWidth = Math.max(0.07 * r, 0.6);
      ctx.stroke();

      ctx.fillStyle = rgba('#FFFFFF', 0.94);
      ctx.beginPath();
      ctx.arc(knotX - 0.08 * R, knotY - 0.04 * R, 0.10 * R, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}
