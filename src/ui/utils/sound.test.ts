import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyMoveSound,
  playChessSound,
  playMoveSound,
  resetSoundEngine,
  type ChessSoundKind,
} from "./sound";

function createMockAudioContextClass() {
  const createdOscillators: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const createdBufferSources: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const resume = vi.fn().mockResolvedValue(undefined);

  class MockAudioContext {
    state: AudioContextState = "running";
    currentTime = 1.0;
    sampleRate = 44100;
    destination = {};
    resume = resume;

    createOscillator() {
      const osc = {
        type: "sine" as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdOscillators.push(osc);
      return osc;
    }

    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    }

    createBiquadFilter() {
      return {
        type: "bandpass" as BiquadFilterType,
        frequency: { setValueAtTime: vi.fn() },
        Q: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
      };
    }

    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return {
        getChannelData: () => data,
      };
    }

    createBufferSource() {
      const source = {
        buffer: null as unknown,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      createdBufferSources.push(source);
      return source;
    }
  }

  return {
    MockAudioContext,
    createdOscillators,
    createdBufferSources,
    resume,
  };
}

describe("sound classification and Web Audio synthesis", () => {
  afterEach(() => {
    resetSoundEngine();
    vi.unstubAllGlobals();
  });

  it("classifies SAN moves and gameOver states accurately", () => {
    expect(classifyMoveSound(null, null)).toBeNull();
    expect(classifyMoveSound("", null)).toBeNull();
    expect(classifyMoveSound("e4", null)).toBe("move");
    expect(classifyMoveSound("Nf3", null)).toBe("move");
    expect(classifyMoveSound("Rae1", null)).toBe("move");

    expect(classifyMoveSound("Nxe4", null)).toBe("capture");
    expect(classifyMoveSound("exd6", null)).toBe("capture");

    expect(classifyMoveSound("O-O", null)).toBe("castle");
    expect(classifyMoveSound("O-O-O", null)).toBe("castle");

    expect(classifyMoveSound("Qxe5+", null)).toBe("check");
    expect(classifyMoveSound("O-O+", null)).toBe("check");
    expect(classifyMoveSound("exd8=Q+", null)).toBe("check");

    expect(classifyMoveSound("e8=Q", null)).toBe("promotion");
    expect(classifyMoveSound("exd8=N", null)).toBe("promotion");

    expect(classifyMoveSound("Qh4#", "Black")).toBe("gameOver");
    expect(classifyMoveSound("e8=Q#", "White")).toBe("gameOver");
    expect(classifyMoveSound("Kf7", "Stalemate")).toBe("gameOver");
    expect(classifyMoveSound("Kh1", "InsufficientMaterial")).toBe("gameOver");
    expect(classifyMoveSound("Re1", "FiftyMoveRule")).toBe("gameOver");
  });

  it("gracefully no-ops when Web Audio API is unavailable", () => {
    vi.stubGlobal("window", {});
    expect(playChessSound("move")).toBe(false);
    expect(playMoveSound("e4", null)).toBe("move");
    expect(playMoveSound(null, null)).toBeNull();
  });

  it("synthesizes all six cue types cleanly when AudioContext is available", () => {
    const mock = createMockAudioContextClass();
    vi.stubGlobal("window", { AudioContext: mock.MockAudioContext });

    const kinds: ChessSoundKind[] = [
      "move",
      "capture",
      "castle",
      "check",
      "promotion",
      "gameOver",
    ];

    for (const kind of kinds) {
      const beforeOsc = mock.createdOscillators.length;
      const beforeNoise = mock.createdBufferSources.length;

      expect(playChessSound(kind)).toBe(true);
      expect(mock.createdOscillators.length).toBeGreaterThan(beforeOsc);
      expect(mock.createdBufferSources.length).toBeGreaterThan(beforeNoise);
    }

    // Castle schedules two distinct wooden taps (2 oscillators + 2 noise bursts)
    const beforeCastleOsc = mock.createdOscillators.length;
    playMoveSound("O-O", null);
    expect(mock.createdOscillators.length - beforeCastleOsc).toBe(2);
  });
});
