import type { BoardThemeSpec } from './boardThemes';
import { cAlpha, rgba } from './colorUtils';

const DEG = Math.PI / 180;

export function buildStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotDeg: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const angle = (90 + i * 30 + rotDeg) * DEG;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function drawMiniBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  petalColor: string,
  centerColor: string,
  rotDeg = 0,
): void {
  const petalR = radius * 0.54;
  const offset = radius * 0.50;
  const centerR = radius * 0.30;

  ctx.fillStyle = petalColor;
  for (let p = 0; p < 5; p++) {
    const a = (-90 + p * 72 + rotDeg) * DEG;
    const px = cx + Math.cos(a) * offset;
    const py = cy + Math.sin(a) * offset;
    ctx.beginPath();
    ctx.arc(px, py, petalR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.fill();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * 45) * DEG;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * Procedural surface texture drawn while clipped to innerPath.
 */
export function drawBoardPattern(
  ctx: CanvasRenderingContext2D,
  theme: BoardThemeSpec,
  cx: number,
  cy: number,
  s: number,
  rotDeg: number,
): void {
  const pattern = theme.patternStyle;

  if (pattern === 'WOOD_GRAIN') {
    const step = Math.max(1.05 * s, 9);
    const startY = cy - 14.5 * s;
    const endY = cy + 14.5 * s;
    let i = 0;
    ctx.lineCap = 'butt';
    ctx.lineWidth = step * 0.44;
    for (let gy = startY; gy <= endY; gy += step) {
      ctx.strokeStyle = i % 2 === 0 ? cAlpha(theme.grainDark) : cAlpha(theme.grainLight);
      ctx.beginPath();
      ctx.moveTo(cx - 14 * s, gy);
      ctx.lineTo(cx + 14 * s, gy + 1.8 * s);
      ctx.stroke();
      i++;
    }
    return;
  }

  if (pattern === 'JADE_VEINS' || pattern === 'ROSE_QUARTZ_VEINS') {
    const isQuartz = pattern === 'ROSE_QUARTZ_VEINS';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotDeg * DEG);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < 7; i++) {
      const offsetY = (i - 3) * 3.1 * s;
      const isEven = i % 2 === 0;
      ctx.lineWidth = Math.max(s * (isEven ? 0.28 : 0.16), 1.2);
      ctx.strokeStyle = isQuartz
        ? isEven
          ? rgba('#FFFFFF', 0.34)
          : rgba('#FFF0F5', 0.24)
        : isEven
          ? rgba('#A7F3D0', 0.22)
          : rgba('#6EE7B7', 0.14);

      ctx.beginPath();
      for (let step = 0; step <= 8; step++) {
        const t = step / 4 - 1;
        const lx = t * 13.5 * s;
        const ly = offsetY + Math.sin(step * 1.15 + i * 1.4) * 1.4 * s;
        if (step === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    }
    ctx.restore();

    const haloGrad = ctx.createRadialGradient(
      cx - 3.2 * s,
      cy - 3.8 * s,
      0,
      cx - 3.2 * s,
      cy - 3.8 * s,
      9.5 * s,
    );
    haloGrad.addColorStop(0, rgba('#FFFFFF', isQuartz ? 0.28 : 0.14));
    haloGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(cx - 3.2 * s, cy - 3.8 * s, 9.5 * s, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (pattern === 'LAPIS_PYRITE') {
    for (let i = 0; i < 5; i++) {
      const px = cx + Math.cos(i * 1.3) * 5.2 * s;
      const py = cy + Math.sin(i * 1.7) * 4.8 * s;
      const g = ctx.createRadialGradient(px, py, 0, px, py, 5.5 * s);
      g.addColorStop(0, rgba('#4273D6', 0.22));
      g.addColorStop(1, 'rgba(66,115,214,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 46; i++) {
      const a = (i * 137.508 + rotDeg) * DEG;
      const dist = s * (1.2 + ((i * 29) % 108) / 10);
      const r = Math.max(s * (0.09 + (i % 3) * 0.055), 1);
      ctx.fillStyle = i % 3 === 0 ? rgba('#FFE58F', 0.72) : rgba('#D6AE4D', 0.45);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (pattern === 'TERRACOTTA_MATTE') {
    ctx.lineWidth = 0.45 * s;
    for (let i = 1; i <= 6; i++) {
      ctx.strokeStyle = i % 2 === 0 ? cAlpha(theme.grainDark) : cAlpha(theme.grainLight);
      ctx.beginPath();
      ctx.arc(cx, cy, i * 2.15 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 32; i++) {
      const a = (i * 113 + rotDeg) * DEG;
      const dist = s * (1.5 + ((i * 37) % 105) / 10);
      const r = Math.max(0.16 * s, 1.2);
      ctx.fillStyle = i % 2 === 0 ? rgba('#4A190C', 0.14) : rgba('#F7E2C6', 0.12);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (pattern === 'AMBER_GLOW') {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 13 * s);
    g.addColorStop(0, rgba('#FFE49E', 0.34));
    g.addColorStop(0.55, rgba('#FFA938', 0.14));
    g.addColorStop(1, rgba('#521F03', 0.25));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 13 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba('#FFF2C2', 0.28);
    for (let i = 0; i < 18; i++) {
      const a = (i * 149 + rotDeg) * DEG;
      const dist = s * (2.2 + ((i * 41) % 92) / 10);
      const r = s * (0.14 + (i % 3) * 0.06);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (pattern === 'CYBER_PCB') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 6; i++) {
      const a1 = (i * 60 + rotDeg) * DEG;
      const a2 = (i * 60 + 30 + rotDeg) * DEG;
      const pStartX = cx + Math.cos(a1) * 3 * s;
      const pStartY = cy + Math.sin(a1) * 3 * s;
      const pMidX = cx + Math.cos(a1) * 6.8 * s;
      const pMidY = cy + Math.sin(a1) * 6.8 * s;
      const pEndX = cx + Math.cos(a2) * 9.8 * s;
      const pEndY = cy + Math.sin(a2) * 9.8 * s;

      const traceHex = i % 2 === 0 ? '#22D3EE' : '#39FF88';
      ctx.strokeStyle = rgba(traceHex, i % 2 === 0 ? 0.16 : 0.13);
      ctx.lineWidth = Math.max(0.11 * s, 1.1);
      ctx.beginPath();
      ctx.moveTo(pStartX, pStartY);
      ctx.lineTo(pMidX, pMidY);
      ctx.lineTo(pEndX, pEndY);
      ctx.stroke();

      ctx.strokeStyle = rgba(traceHex, 0.34);
      ctx.beginPath();
      ctx.arc(pMidX, pMidY, 0.24 * s, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = rgba(traceHex, 0.30);
      ctx.beginPath();
      ctx.arc(pEndX, pEndY, 0.18 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (pattern === 'GALAXY_NEBULA') {
    const nebulae = [
      { ox: -3.6, oy: -2.4, r: 8.4, hex: '#A855F7', a: 0.36 },
      { ox: 4.2, oy: 2.6, r: 7.8, hex: '#EC4899', a: 0.28 },
      { ox: 1.4, oy: -4.6, r: 6.0, hex: '#38BDF8', a: 0.20 },
    ];
    for (const n of nebulae) {
      const gx = cx + n.ox * s;
      const gy = cy + n.oy * s;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, n.r * s);
      g.addColorStop(0, rgba(n.hex, n.a));
      g.addColorStop(1, rgba(n.hex, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, n.r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 34; i++) {
      const a = (i * 137.5 + rotDeg) * DEG;
      const dist = s * (1.4 + ((i * 31) % 108) / 10);
      const alpha = 0.30 + (i % 4) * 0.14;
      const r = Math.max(s * (0.07 + (i % 3) * 0.04), 0.9);
      ctx.fillStyle = rgba('#FFFFFF', alpha);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (pattern === 'PARCHMENT_VIGNETTE') {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 13.4 * s);
    g.addColorStop(0, 'rgba(140,98,51,0)');
    g.addColorStop(0.68, rgba('#8C6233', 0.12));
    g.addColorStop(1, rgba('#543618', 0.34));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 13.4 * s, 0, Math.PI * 2);
    ctx.fill();

    const step = Math.max(1.4 * s, 11);
    ctx.strokeStyle = rgba('#6B4C2A', 0.06);
    ctx.lineWidth = 1;
    for (let gy = cy - 14 * s; gy <= cy + 14 * s; gy += step) {
      ctx.beginPath();
      ctx.moveTo(cx - 14 * s, gy);
      ctx.lineTo(cx + 14 * s, gy);
      ctx.stroke();
    }
    return;
  }

  if (pattern === 'GLACIER_CRYSTAL') {
    ctx.strokeStyle = rgba('#FFFFFF', 0.36);
    ctx.lineWidth = Math.max(0.24 * s, 1.4);
    for (let i = 0; i < 6; i++) {
      const a = (30 + i * 60 + rotDeg) * DEG;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 13.5 * s, cy + Math.sin(a) * 13.5 * s);
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(cx - 10 * s, cy - 10 * s, cx + 10 * s, cy + 10 * s);
    g.addColorStop(0, rgba('#FFFFFF', 0.42));
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, rgba('#7DD3FC', 0.18));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (pattern === 'SAKURA_BLOSSOM') {
    for (let i = 0; i < 6; i++) {
      const a = (90 + i * 60 + rotDeg) * DEG;
      const bx = cx + Math.cos(a) * 9.8 * s;
      const by = cy + Math.sin(a) * 9.8 * s;
      drawMiniBlossom(ctx, bx, by, 0.72 * s, rgba('#F49AB5', 0.34), rgba('#FFE599', 0.45), i * 18);
    }
    return;
  }

  if (pattern === 'LAVENDER_LACE') {
    const g = ctx.createLinearGradient(cx - 11 * s, cy - 11 * s, cx + 11 * s, cy + 11 * s);
    g.addColorStop(0, rgba('#FFFFFF', 0.35));
    g.addColorStop(0.5, rgba('#E9D5FF', 0.22));
    g.addColorStop(1, rgba('#FBCFE8', 0.28));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (pattern === 'GARDEN_MEADOW') {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 10.5 * s);
    g.addColorStop(0, rgba('#FFFFFF', 0.36));
    g.addColorStop(0.55, rgba('#A7F3D0', 0.16));
    g.addColorStop(1, 'rgba(167,243,208,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 10.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Special central medallion ornament for LAVENDER_LACE, CYBER_PCB, SAKURA_BLOSSOM.
 */
export function drawCenterOrnament(
  ctx: CanvasRenderingContext2D,
  theme: BoardThemeSpec,
  cx: number,
  cy: number,
  s: number,
  rotDeg: number,
): void {
  if (theme.patternStyle === 'CYBER_PCB') {
    ctx.strokeStyle = rgba('#22D3EE', 0.34);
    ctx.lineWidth = Math.max(s * 0.09, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6 * s, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba('#39FF88', 0.32);
    ctx.lineWidth = Math.max(s * 0.08, 0.9);
    for (let i = 0; i < 6; i++) {
      const a = (i * 60 + rotDeg) * DEG;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 1.6 * s, cy + Math.sin(a) * 1.6 * s);
      ctx.lineTo(cx + Math.cos(a) * 3.6 * s, cy + Math.sin(a) * 3.6 * s);
      ctx.stroke();
    }
    return;
  }

  if (theme.patternStyle === 'SAKURA_BLOSSOM') {
    drawMiniBlossom(ctx, cx, cy, 2.15 * s, rgba('#F397B4', 0.24), rgba('#FCD34D', 0.38), rotDeg);
    return;
  }

  if (theme.patternStyle === 'LAVENDER_LACE') {
    ctx.lineWidth = Math.max(s * 0.075, 0.9);
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 + rotDeg) * DEG;
      const hx = cx + Math.cos(a) * 3.15 * s;
      const hy = cy + Math.sin(a) * 3.15 * s;
      ctx.strokeStyle = i % 2 === 0 ? rgba('#936BB8', 0.24) : rgba('#FFFFFF', 0.48);
      ctx.beginPath();
      ctx.arc(hx, hy, 1.45 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba('#936BB8', 0.24);
    ctx.beginPath();
    ctx.arc(cx, cy, 4.6 * s, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/**
 * Exterior plinth rim decoration according to theme.rimDecorStyle.
 */
export function drawRimDecoration(
  ctx: CanvasRenderingContext2D,
  theme: BoardThemeSpec,
  cx: number,
  cy: number,
  s: number,
  rotDeg: number,
): void {
  const rim = theme.rimDecorStyle;

  if (
    rim === 'BRASS_RIVETS' ||
    rim === 'BRONZE_RIVETS' ||
    rim === 'SILVER_RIVETS' ||
    rim === 'PEARL_RIVETS'
  ) {
    const r = 0.34 * s;
    const stops: [string, string, string] =
      rim === 'BRASS_RIVETS'
        ? [theme.filigreeBright, theme.filigreeAccent, '#5A3D17']
        : rim === 'BRONZE_RIVETS'
          ? ['#EBD0A0', '#9E7742', '#473118']
          : rim === 'SILVER_RIVETS'
            ? ['#FFFFFF', '#B8C4D4', '#475569']
            : ['#FFFFFF', '#FFF0F5', '#D6B4C2'];

    for (let i = 0; i < 6; i++) {
      const a = (120 + i * 60 + rotDeg) * DEG;
      const sx = cx + Math.cos(a) * 13.45 * s;
      const sy = cy + Math.sin(a) * 13.45 * s;

      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.arc(sx, sy + 0.08 * s, r * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Dome gradient
      const gx = sx - 0.3 * r;
      const gy = sy - 0.3 * r;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.4 * r);
      g.addColorStop(0, stops[0]);
      g.addColorStop(0.55, stops[1]);
      g.addColorStop(1, stops[2]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (rim === 'GALAXY_STARS') {
    for (let i = 0; i < 18; i++) {
      const a = (i * 20 + rotDeg) * DEG;
      const dist = s * (13.15 + (i % 3) * 0.32);
      const px = cx + Math.cos(a) * dist;
      const py = cy + Math.sin(a) * dist;
      if (i % 3 === 0) {
        const outer = 0.44 * s;
        drawFourPointStar(ctx, px, py, outer, outer * 0.28, '#FDF4FF');
      } else {
        const r = Math.max(0.16 * s, 1.2);
        ctx.fillStyle = i % 2 === 0 ? rgba('#BAE6FD', 0.85) : rgba('#F5D0FE', 0.78);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (rim === 'SAKURA_BRANCHES') {
    for (let i = 0; i < 6; i++) {
      const valleyDeg = 120 + i * 60 + rotDeg;
      const aL = (valleyDeg - 11) * DEG;
      const aM = valleyDeg * DEG;
      const aR = (valleyDeg + 11) * DEG;

      const pLx = cx + Math.cos(aL) * 13.45 * s;
      const pLy = cy + Math.sin(aL) * 13.45 * s;
      const pMx = cx + Math.cos(aM) * 13.55 * s;
      const pMy = cy + Math.sin(aM) * 13.55 * s;
      const pRx = cx + Math.cos(aR) * 13.30 * s;
      const pRy = cy + Math.sin(aR) * 13.30 * s;

      ctx.strokeStyle = '#704832';
      ctx.lineWidth = Math.max(s * 0.14, 1.2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pLx, pLy);
      ctx.lineTo(pMx, pMy);
      ctx.lineTo(pRx, pRy);
      ctx.stroke();

      drawMiniBlossom(ctx, pMx, pMy, 0.48 * s, '#FFC1D6', '#FFE082', valleyDeg);
      drawMiniBlossom(ctx, pRx, pRy, 0.30 * s, '#FFDCE8', '#FFE599', valleyDeg + 20);
    }
    return;
  }

  if (rim === 'GARDEN_DAISIES') {
    for (let i = 0; i < 6; i++) {
      const valleyDeg = 120 + i * 60 + rotDeg;
      const pMx = cx + Math.cos(valleyDeg * DEG) * 13.45 * s;
      const pMy = cy + Math.sin(valleyDeg * DEG) * 13.45 * s;

      for (const side of [-1, 1]) {
        const la = (valleyDeg + side * 8.5) * DEG;
        const lx = cx + Math.cos(la) * 13.45 * s;
        const ly = cy + Math.sin(la) * 13.45 * s;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((valleyDeg + side * 40) * DEG);
        ctx.fillStyle = '#86C596';
        ctx.beginPath();
        ctx.ellipse(0, 0, 0.34 * s, 0.18 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      drawMiniBlossom(ctx, pMx, pMy, 0.46 * s, '#FFFFFF', '#FACC15', valleyDeg);
    }
  }
}
