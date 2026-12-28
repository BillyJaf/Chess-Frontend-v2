import type { GameOver } from "../../api/types";
import type { LocalTermination } from "../types/types";

export type ChessSoundKind =
  "move" | "capture" | "castle" | "check" | "promotion" | "gameOver";

type AudioContextConstructor = typeof AudioContext;

interface WindowWithWebkitAudio {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
}

let sharedAudioContext: AudioContext | null = null;
let cachedNoiseBuffer: { ctx: AudioContext; buffer: AudioBuffer } | null = null;

/**
 * Classifies the sound cue for a move purely from SAN notation and backend
 * game-over status (zero chess rule duplication and zero API calls).
 */
export function classifyMoveSound(
  sanMove: string | null | undefined,
  gameOver: GameOver | null | undefined,
): ChessSoundKind | null {
  if (gameOver !== null && gameOver !== undefined) {
    return "gameOver";
  }

  if (!sanMove) {
    return null;
  }

  const trimmed = sanMove.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.endsWith("+") || trimmed.endsWith("#")) {
    return "check";
  }

  if (trimmed.includes("=")) {
    return "promotion";
  }

  if (trimmed.startsWith("O-O")) {
    return "castle";
  }

  if (trimmed.includes("x")) {
    return "capture";
  }

  return "move";
}

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as WindowWithWebkitAudio;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) {
    return null;
  }

  if (sharedAudioContext && sharedAudioContext.state !== "closed") {
    return sharedAudioContext;
  }

  try {
    sharedAudioContext = new Ctor();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (cachedNoiseBuffer && cachedNoiseBuffer.ctx === ctx) {
    return cachedNoiseBuffer.buffer;
  }

  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.08));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic crisp noise burst for subtle wooden attack transients.
    let seed = 0x12345678;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const sample = (seed / 0xffffffff) * 2 - 1;
      const decay = 1 - i / length;
      data[i] = sample * decay;
    }
    cachedNoiseBuffer = { ctx, buffer };
    return buffer;
  } catch {
    return null;
  }
}

interface WoodTapOptions {
  baseFreq: number;
  endFreq: number;
  filterFreq: number;
  filterQ?: number;
  gain: number;
  noiseGain?: number;
  duration: number;
}

function scheduleWoodTap(
  ctx: AudioContext,
  startTime: number,
  {
    baseFreq,
    endFreq,
    filterFreq,
    filterQ = 1.8,
    gain,
    noiseGain = gain * 0.65,
    duration,
  }: WoodTapOptions,
): void {
  // 1. Woody resonant body
  const osc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(baseFreq, startTime);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(20, endFreq),
    startTime + duration * 0.85,
  );

  bodyGain.gain.setValueAtTime(0.0001, startTime);
  bodyGain.gain.linearRampToValueAtTime(gain, startTime + 0.003);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(bodyGain);
  bodyGain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.015);

  // 2. Crisp filtered wood-on-wood attack transient
  const noiseBuffer = getNoiseBuffer(ctx);
  if (noiseBuffer && noiseGain > 0) {
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(filterQ, startTime);

    const transientGain = ctx.createGain();
    const clickDuration = Math.min(duration * 0.75, 0.042);
    transientGain.gain.setValueAtTime(0.0001, startTime);
    transientGain.gain.linearRampToValueAtTime(noiseGain, startTime + 0.002);
    transientGain.gain.exponentialRampToValueAtTime(
      0.0001,
      startTime + clickDuration,
    );

    noiseSource.connect(filter);
    filter.connect(transientGain);
    transientGain.connect(ctx.destination);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + clickDuration + 0.015);
  }
}

function scheduleTone(
  ctx: AudioContext,
  startTime: number,
  frequency: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = "sine",
  destination: AudioNode = ctx.destination,
): void {
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startTime);

  const attack = Math.min(0.012, duration * 0.12);
  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.linearRampToValueAtTime(peakGain, startTime + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gainNode);
  gainNode.connect(destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

function scheduleChessSound(ctx: AudioContext, kind: ChessSoundKind): void {
  const now = ctx.currentTime;

  switch (kind) {
    case "move": {
      scheduleWoodTap(ctx, now, {
        baseFreq: 245,
        endFreq: 118,
        filterFreq: 1150,
        gain: 0.21,
        duration: 0.055,
      });
      break;
    }

    case "capture": {
      // Fuller wooden knock with crisp secondary clack
      scheduleWoodTap(ctx, now, {
        baseFreq: 190,
        endFreq: 72,
        filterFreq: 1500,
        filterQ: 1.35,
        gain: 0.27,
        noiseGain: 0.2,
        duration: 0.078,
      });
      scheduleWoodTap(ctx, now + 0.018, {
        baseFreq: 310,
        endFreq: 150,
        filterFreq: 2050,
        filterQ: 2.0,
        gain: 0.11,
        noiseGain: 0.12,
        duration: 0.036,
      });
      break;
    }

    case "castle": {
      // Distinct wooden double-tap (King then Rook)
      scheduleWoodTap(ctx, now, {
        baseFreq: 225,
        endFreq: 105,
        filterFreq: 1050,
        gain: 0.2,
        duration: 0.052,
      });
      scheduleWoodTap(ctx, now + 0.095, {
        baseFreq: 280,
        endFreq: 138,
        filterFreq: 1320,
        gain: 0.21,
        duration: 0.052,
      });
      break;
    }

    case "check": {
      // Crisp move tap paired with a restrained alert ping
      scheduleWoodTap(ctx, now, {
        baseFreq: 250,
        endFreq: 120,
        filterFreq: 1200,
        gain: 0.18,
        duration: 0.05,
      });
      scheduleTone(ctx, now + 0.008, 880, 0.15, 0.095, "sine");
      scheduleTone(ctx, now + 0.008, 1318.5, 0.11, 0.04, "triangle");
      break;
    }

    case "promotion": {
      // Wooden placement + bright ascending promotion chime
      scheduleWoodTap(ctx, now, {
        baseFreq: 255,
        endFreq: 125,
        filterFreq: 1250,
        gain: 0.18,
        duration: 0.05,
      });
      scheduleTone(ctx, now + 0.01, 523.25, 0.16, 0.085, "triangle");
      scheduleTone(ctx, now + 0.06, 659.25, 0.17, 0.085, "triangle");
      scheduleTone(ctx, now + 0.11, 1046.5, 0.22, 0.09, "sine");
      break;
    }

    case "gameOver": {
      // Soft tap + warm muted closing chord
      scheduleWoodTap(ctx, now, {
        baseFreq: 215,
        endFreq: 98,
        filterFreq: 980,
        gain: 0.16,
        duration: 0.055,
      });
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(1400, now);
      lowpass.connect(ctx.destination);

      scheduleTone(ctx, now + 0.02, 261.63, 0.46, 0.075, "triangle", lowpass);
      scheduleTone(ctx, now + 0.04, 329.63, 0.46, 0.065, "triangle", lowpass);
      scheduleTone(ctx, now + 0.06, 392.0, 0.48, 0.07, "sine", lowpass);
      break;
    }
  }
}

/**
 * Determines whether a termination state transition should trigger the
 * resignation closing chord.
 */
export function shouldPlayResignationSound(
  prevTermination: LocalTermination | null,
  nextTermination: LocalTermination | null,
  soundEnabled: boolean,
): boolean {
  return (
    soundEnabled &&
    prevTermination === null &&
    nextTermination?.kind === "resignation"
  );
}

/**
 * Synthesises a subtle wooden chess sound cue via the Web Audio API.
 * Gracefully no-ops and returns false if Web Audio is unavailable.
 */
export function playChessSound(kind: ChessSoundKind): boolean {
  const ctx = getAudioContext();
  if (!ctx) {
    return false;
  }

  try {
    if (ctx.state === "suspended") {
      void (async () => {
        try {
          await ctx.resume();
          if (ctx.state !== "running" || sharedAudioContext !== ctx) {
            return;
          }
          scheduleChessSound(ctx, kind);
        } catch {
          // Ignore autoplay policy rejections or closed context errors.
        }
      })();
      return true;
    }

    scheduleChessSound(ctx, kind);
    return true;
  } catch {
    return false;
  }
}

export function playMoveSound(
  sanMove: string | null | undefined,
  gameOver: GameOver | null | undefined,
): ChessSoundKind | null {
  const kind = classifyMoveSound(sanMove, gameOver);
  if (!kind) {
    return null;
  }
  playChessSound(kind);
  return kind;
}

/**
 * Resets cached Web Audio singletons (primarily for deterministic unit tests).
 */
export function resetSoundEngine(): void {
  sharedAudioContext = null;
  cachedNoiseBuffer = null;
}
