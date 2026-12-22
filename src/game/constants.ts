import type {
  ArcanePowerType,
  AvatarId,
  CornerId,
  UiThemeId,
} from '../types/game';

export const SAFE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const PRESENCE_GRACE_MS = 45000;
export const PRESENCE_HEARTBEAT_MS = 15000;

export const TTL_WAITING_MS = 2 * 60 * 60 * 1000; // +2h
export const TTL_PLAYING_MS = 24 * 60 * 60 * 1000; // +24h
export const TTL_FINISHED_MS = 7 * 24 * 60 * 60 * 1000; // +7d

export const DEFAULT_ELO = 1000;
export const MIN_ELO = 100;

export const CORNER_COLORS: Record<
  CornerId,
  {
    name: string;
    primary: string;
    glow: string;
    deep: string;
    tip: { q: number; r: number };
  }
> = {
  0: {
    name: 'Rojo',
    primary: '#E0313F',
    glow: '#FF969D',
    deep: '#780B14',
    tip: { q: -4, r: 8 },
  },
  1: {
    name: 'Violeta',
    primary: '#924AE0',
    glow: '#DAB0FF',
    deep: '#441678',
    tip: { q: -8, r: 4 },
  },
  2: {
    name: 'Verde',
    primary: '#1FA366',
    glow: '#8BF3BF',
    deep: '#0A4F30',
    tip: { q: -4, r: -4 },
  },
  3: {
    name: 'Azul',
    primary: '#2476E8',
    glow: '#91C8FF',
    deep: '#0C387A',
    tip: { q: 4, r: -8 },
  },
  4: {
    name: 'Ámbar',
    primary: '#EDA216',
    glow: '#FFE294',
    deep: '#875203',
    tip: { q: 8, r: -4 },
  },
  5: {
    name: 'Turquesa',
    primary: '#16ABB8',
    glow: '#8EF2FA',
    deep: '#08545C',
    tip: { q: 4, r: 4 },
  },
};

export const AVATAR_IDS: AvatarId[] = [
  'crown',
  'star',
  'flame',
  'diamond',
  'bolt',
  'shield',
  'moon',
  'lotus',
  'compass',
  'paw',
];

export const AVATAR_LABELS: Record<AvatarId, string> = {
  crown: 'Corona',
  star: 'Estrella',
  flame: 'Llama',
  diamond: 'Diamante',
  bolt: 'Rayo',
  shield: 'Escudo',
  moon: 'Luna',
  lotus: 'Loto',
  compass: 'Brújula',
  paw: 'Zarpa',
};

export interface EloRankInfo {
  name: string;
  color: string;
  min: number;
  max: number | null;
}

export const ELO_RANKS: EloRankInfo[] = [
  { name: 'Iniciado', color: '#CD7F32', min: 0, max: 949 },
  { name: 'Aprendiz', color: '#B8C7D9', min: 950, max: 1149 },
  { name: 'Estratega', color: '#F5B942', min: 1150, max: 1349 },
  { name: 'Místico', color: '#00E5FF', min: 1350, max: 1549 },
  { name: 'Arcano', color: '#B388FF', min: 1550, max: null },
];

export function getEloRank(elo: number): EloRankInfo {
  for (let i = ELO_RANKS.length - 1; i >= 0; i--) {
    if (elo >= ELO_RANKS[i].min) return ELO_RANKS[i];
  }
  return ELO_RANKS[0];
}

export const UI_THEMES: Array<{
  id: UiThemeId;
  label: string;
  accent: string;
  secondary: string;
  bg: string;
  surface: string;
  border: string;
  themeColor: string;
}> = [
  { id: 'obsidian_neon', label: 'Obsidiana Neón', accent: '#7C3AED', secondary: '#06B6D4', bg: '#0B0A10', surface: '#151320', border: '#312B49', themeColor: '#0B0A10' },
  { id: 'classic_gold', label: 'Oro Clásico', accent: '#D4A853', secondary: '#9F7AEA', bg: '#100D09', surface: '#1A150E', border: '#423522', themeColor: '#100D09' },
  { id: 'royal_navy', label: 'Azul Real', accent: '#3B82F6', secondary: '#38BDF8', bg: '#0A101E', surface: '#121A2C', border: '#283552', themeColor: '#0A101E' },
  { id: 'forest_emerald', label: 'Esmeralda', accent: '#10B981', secondary: '#F5B942', bg: '#071310', surface: '#0F1F1B', border: '#214238', themeColor: '#071310' },
  { id: 'velvet_rose', label: 'Rosa Terciopelo', accent: '#EC4899', secondary: '#A78BFA', bg: '#130910', surface: '#1D101A', border: '#46253E', themeColor: '#130910' },
  { id: 'light_minimal', label: 'Minimalista', accent: '#4F46E5', secondary: '#0891B2', bg: '#F3F5FA', surface: '#FFFFFF', border: '#CBD5E1', themeColor: '#F3F5FA' },
];

export const ARCANE_POWER_META: Record<
  ArcanePowerType,
  { name: string; short: string; color: string; desc: string; targetType: 'self' | 'enemy_piece' | 'empty_hole' | 'own_piece' }
> = {
  freeze: {
    name: 'Congelar',
    short: 'Hielo',
    color: '#38BDF8',
    desc: 'Congela una ficha rival 1 ronda (se puede saltar).',
    targetType: 'enemy_piece',
  },
  wall: {
    name: 'Muro',
    short: 'Muro',
    color: '#A78BFA',
    desc: 'Coloca un muro en una casilla vacía (bloquea salto y aterrizaje).',
    targetType: 'empty_hole',
  },
  shield: {
    name: 'Escudo',
    short: 'Escudo',
    color: '#34D399',
    desc: 'Protege una ficha propia contra congelación.',
    targetType: 'own_piece',
  },
  phantom: {
    name: 'Fantasma',
    short: 'Fant.',
    color: '#C084FC',
    desc: 'Permite saltar muros en este turno.',
    targetType: 'self',
  },
  double_step: {
    name: 'Doble paso',
    short: 'Doble',
    color: '#FBBF24',
    desc: 'Te otorga un segundo movimiento consecutivo.',
    targetType: 'self',
  },
  shove_jump: {
    name: 'Salto ímpetu',
    short: 'Ímpetu',
    color: '#FB923C',
    desc: 'Marca impulso arcano para el siguiente salto.',
    targetType: 'self',
  },
  decoy: {
    name: 'Señuelo',
    short: 'Señ.',
    color: '#22D3EE',
    desc: 'Coloca un señuelo saltable temporal en una casilla vacía.',
    targetType: 'empty_hole',
  },
  skip: {
    name: 'Eclipse',
    short: 'Salto',
    color: '#F43F5E',
    desc: 'Salta el próximo turno del siguiente rival activo.',
    targetType: 'self',
  },
};

export function getCornersForPlayerCount(count: number): CornerId[] {
  switch (count) {
    case 2:
      return [0, 3];
    case 3:
      return [0, 2, 4];
    case 4:
      return [0, 1, 3, 4];
    case 5:
      return [0, 1, 2, 3, 4];
    case 6:
    default:
      return [0, 1, 2, 3, 4, 5];
  }
}

export function generateSafeCode(length: number): string {
  let out = '';
  const arr = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    for (let i = 0; i < length; i++) {
      out += SAFE_CODE_ALPHABET[arr[i] % SAFE_CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      out += SAFE_CODE_ALPHABET[Math.floor(Math.random() * SAFE_CODE_ALPHABET.length)];
    }
  }
  return out;
}

export function sanitizeDisplayName(name: string): string {
  const cleaned = name.replace(/\s+/g, ' ').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Jugador';
}

export function pairDocId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}
