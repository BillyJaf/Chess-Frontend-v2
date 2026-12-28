import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyMoveSound,
  playChessSound,
  playMoveSound,
  resetSoundEngine,
  shouldPlayResignationSound,
  type ChessSoundKind,
} from "./sound";

interface MockAudioContextOptions {
  initialState?: AudioContextState;
  initialCurrentTime?: number;
  resumeImpl?: (ctx: MockAudioContextInstance) => Promise<void>;
}

interface MockAudioContextInstance {
  state: AudioContextState;
  currentTime: number;
}

function createMockAudioContextClass(options: MockAudioContextOptions = {}) {
  const createdOscillators: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const createdBufferSources: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const instances: MockAudioContextInstance[] = [];
  const resume = vi.fn(function (this: MockAudioContextInstance) {
    if (options.resumeImpl) {
      return options.resumeImpl(this);
    }
    this.state = "running";
    return Promise.resolve();
  });

  class MockAudioContext {
    state: AudioContextState = options.initialState ?? "running";
    currentTime = options.initialCurrentTime ?? 1.0;
    sampleRate = 44100;
    destination = {};
    resume = resume;

    constructor() {
      instances.push(this);
    }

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
    instances,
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

  it("synthesises all six cue types cleanly when AudioContext is available", () => {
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

  it("awaits ctx.resume() before scheduling nodes when AudioContext starts suspended", async () => {
    let resolveResume!: () => void;
    const resumePromise = new Promise<void>((resolve) => {
      resolveResume = resolve;
    });

    const mock = createMockAudioContextClass({
      initialState: "suspended",
      initialCurrentTime: 0,
      resumeImpl: async (ctx) => {
        await resumePromise;
        ctx.state = "running";
        ctx.currentTime = 2.5;
      },
    });
    vi.stubGlobal("window", { AudioContext: mock.MockAudioContext });

    expect(playChessSound("gameOver")).toBe(true);
    expect(mock.resume).toHaveBeenCalledTimes(1);
    // Nothing should be scheduled synchronously while resume() is pending.
    expect(mock.createdOscillators).toHaveLength(0);
    expect(mock.createdBufferSources).toHaveLength(0);

    resolveResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(mock.createdOscillators.length).toBeGreaterThan(0);
    expect(mock.createdBufferSources.length).toBeGreaterThan(0);
    // First scheduled node starts at the post-resume currentTime (2.5), not 0.
    expect(mock.createdOscillators[0].start).toHaveBeenCalledWith(2.5);
  });

  it("catches ctx.resume() rejections gracefully without scheduling nodes", async () => {
    const mock = createMockAudioContextClass({
      initialState: "suspended",
      resumeImpl: () => Promise.reject(new Error("Autoplay blocked")),
    });
    vi.stubGlobal("window", { AudioContext: mock.MockAudioContext });

    expect(playChessSound("move")).toBe(true);
    expect(mock.resume).toHaveBeenCalledTimes(1);

    await Promise.resolve();
    await Promise.resolve();

    expect(mock.createdOscillators).toHaveLength(0);
    expect(mock.createdBufferSources).toHaveLength(0);
  });

  it("skips scheduling if AudioContext closes before resume() resolves", async () => {
    let resolveResume!: () => void;
    const resumePromise = new Promise<void>((resolve) => {
      resolveResume = resolve;
    });

    const mock = createMockAudioContextClass({
      initialState: "suspended",
      resumeImpl: () => resumePromise,
    });
    vi.stubGlobal("window", { AudioContext: mock.MockAudioContext });

    expect(playChessSound("move")).toBe(true);
    mock.instances[0].state = "closed";

    resolveResume();
    await Promise.resolve();
    await Promise.resolve();

    expect(mock.createdOscillators).toHaveLength(0);
    expect(mock.createdBufferSources).toHaveLength(0);
  });

  it("skips scheduling if ctx.resume() resolves while AudioContext remains suspended", async () => {
    const mock = createMockAudioContextClass({
      initialState: "suspended",
      resumeImpl: () => Promise.resolve(),
    });
    vi.stubGlobal("window", { AudioContext: mock.MockAudioContext });

    expect(playChessSound("move")).toBe(true);
    expect(mock.resume).toHaveBeenCalledTimes(1);

    await Promise.resolve();
    await Promise.resolve();

    expect(mock.instances[0].state).toBe("suspended");
    expect(mock.createdOscillators).toHaveLength(0);
    expect(mock.createdBufferSources).toHaveLength(0);
  });

  it("triggers resignation sound only on null -> resignation transition while unmuted", () => {
    const resignation = { kind: "resignation", winner: "Black" } as const;
    const checkmate = { kind: "backend", result: "Black" } as const;

    expect(shouldPlayResignationSound(null, resignation, true)).toBe(true);
    expect(shouldPlayResignationSound(null, resignation, false)).toBe(false);
    expect(shouldPlayResignationSound(resignation, resignation, true)).toBe(
      false,
    );
    expect(shouldPlayResignationSound(null, checkmate, true)).toBe(false);
    expect(shouldPlayResignationSound(resignation, null, true)).toBe(false);
    expect(shouldPlayResignationSound(null, null, true)).toBe(false);
  });
});
