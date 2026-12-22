let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export interface SoundOptions {
  enabled: boolean;
  volumePercent: number;
  vibrationEnabled: boolean;
}

function playTone(
  freq: number,
  durationMs: number,
  volume: number,
  type: OscillatorType = 'sine',
  endFreq?: number,
  delayMs = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx || volume <= 0) return;

  const start = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationMs / 1000);
  }
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(Math.min(0.28, volume * 0.25), start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationMs / 1000 + 0.02);
}

export function vibrate(pattern: number | number[], enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported
  }
}

export function playSelectSound(opts: SoundOptions): void {
  if (!opts.enabled) return;
  const v = opts.volumePercent / 100;
  playTone(520, 65, v, 'triangle', 680);
  vibrate(10, opts.vibrationEnabled);
}

export function playMoveSound(opts: SoundOptions, isJump: boolean, jumpCount = 1): void {
  if (!opts.enabled) return;
  const v = opts.volumePercent / 100;
  if (!isJump) {
    playTone(340, 90, v, 'sine', 260);
    vibrate(15, opts.vibrationEnabled);
    return;
  }
  const steps = Math.min(5, Math.max(1, jumpCount));
  for (let i = 0; i < steps; i++) {
    playTone(380 + i * 75, 85, v, 'triangle', 460 + i * 75, i * 70);
  }
  vibrate(steps > 1 ? [18, 35, 22] : 20, opts.vibrationEnabled);
}

export function playRuneSound(opts: SoundOptions): void {
  if (!opts.enabled) return;
  const v = opts.volumePercent / 100;
  playTone(587, 140, v, 'sine', 880, 0);
  playTone(880, 180, v, 'triangle', 1175, 90);
  vibrate([15, 30, 30], opts.vibrationEnabled);
}

export function playVictorySound(opts: SoundOptions): void {
  if (!opts.enabled) return;
  const v = opts.volumePercent / 100;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    playTone(n, 260, v, 'triangle', n, i * 110);
  });
  vibrate([30, 40, 30, 40, 80], opts.vibrationEnabled);
}

export function playErrorSound(opts: SoundOptions): void {
  if (!opts.enabled) return;
  const v = opts.volumePercent / 100;
  playTone(210, 120, v, 'sawtooth', 150);
  vibrate([25, 30, 25], opts.vibrationEnabled);
}
