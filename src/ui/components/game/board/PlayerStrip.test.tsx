// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../../../App";
import type {
  BestMoveRequest,
  BestMoveResponse,
  LegalMovesResponse,
} from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { GameVisualsProvider } from "../../../context/GameVisualsProvider";
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import { startingPosition } from "../../../utils/constants";
import Game from "../Game";
import PlayerStrip from "./PlayerStrip";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_AFTER_E4_E5 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";
const FEN_AFTER_NF3 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
const FEN_AFTER_NC6 =
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";

const INITIAL_LEGAL_MOVES_PAYLOAD: LegalMovesResponse = {
  game_over: null,
  legal_moves: [
    {
      uci_move: "e2e4",
      san_move: "e4",
      resulting_fen: FEN_AFTER_E4,
      game_over: null,
    },
  ],
};

const BOT_OPENING_E4_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "e2e4",
  san_move: "e4",
  resulting_fen: FEN_AFTER_E4,
  resulting_legal_moves: [
    {
      uci_move: "e7e5",
      san_move: "e5",
      resulting_fen: FEN_AFTER_E4_E5,
      game_over: null,
    },
  ],
};

const BOT_REPLY_E5_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "e7e5",
  san_move: "e5",
  resulting_fen: FEN_AFTER_E4_E5,
  resulting_legal_moves: [
    {
      uci_move: "g1f3",
      san_move: "Nf3",
      resulting_fen: FEN_AFTER_NF3,
      game_over: null,
    },
  ],
};

const BOT_REPLY_NC6_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "b8c6",
  san_move: "Nc6",
  resulting_fen: FEN_AFTER_NC6,
  resulting_legal_moves: [],
};

const HINT_E4_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "e2e4",
  san_move: "e4",
  resulting_fen: FEN_AFTER_E4,
  resulting_legal_moves: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createPointerEvent(type: string): Event {
  if (typeof window.PointerEvent === "function") {
    return new window.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      buttons: 1,
      pointerId: 1,
      pointerType: "mouse",
    });
  }
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: 1,
  });
  Object.defineProperty(event, "pointerId", { value: 1 });
  return event;
}

function clickSquare(container: HTMLElement, square: string) {
  const el = container.querySelector<HTMLElement>(`[data-square="${square}"]`);
  if (!el) {
    throw new Error(`Square ${square} not found`);
  }
  fireEvent(el, createPointerEvent("pointerdown"));
  fireEvent(window, createPointerEvent("pointerup"));
}

function createAbortableDeferredResponse(signal?: AbortSignal | null) {
  let resolve!: (response: Response) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<Response>((res, rej) => {
    resolve = res;
    reject = rej;
    signal?.addEventListener(
      "abort",
      () => {
        rej(new DOMException("The operation was aborted.", "AbortError"));
      },
      { once: true },
    );
  });
  return { promise, resolve, reject };
}

interface TimelineStep {
  fen: string;
  uciMove: string;
  sanMove: string;
}

const CAPTURE_TIMELINE_STEPS: readonly TimelineStep[] = [
  {
    fen: FEN_AFTER_E4,
    uciMove: "e2e4",
    sanMove: "e4",
  },
  {
    fen: "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2",
    uciMove: "d7d5",
    sanMove: "d5",
  },
  {
    fen: "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2",
    uciMove: "e4d5",
    sanMove: "exd5",
  },
  {
    fen: "rnbqkbnr/pp2pppp/2p5/3P4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3",
    uciMove: "c7c6",
    sanMove: "c6",
  },
  {
    fen: "rnbqkbnr/pp2pppp/2P5/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3",
    uciMove: "d5c6",
    sanMove: "dxc6",
  },
  {
    fen: "r1bqkbnr/pp2pppp/2n5/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 4",
    uciMove: "b8c6",
    sanMove: "Nxc6",
  },
  {
    fen: "r1bqkbnr/pp2pppp/2n5/1B6/8/8/PPPP1PPP/RNBQK1NR b KQkq - 1 4",
    uciMove: "f1b5",
    sanMove: "Bb5",
  },
  {
    fen: "r1bqkbnr/1p2pppp/p1n5/1B6/8/8/PPPP1PPP/RNBQK1NR w KQkq - 0 5",
    uciMove: "a7a6",
    sanMove: "a6",
  },
  {
    fen: "r1bqkbnr/1p2pppp/p1B5/8/8/8/PPPP1PPP/RNBQK1NR b KQkq - 0 5",
    uciMove: "b5c6",
    sanMove: "Bxc6+",
  },
];

const CUSTOM_PROMOTION_START_FEN = "k7/4P3/8/8/8/8/8/4K3 w - - 0 1";
const CUSTOM_PROMOTION_AFTER_FEN = "k3Q3/8/8/8/8/8/8/4K3 b - - 0 1";

const StripThinkingDriver: React.FC = () => {
  const { commitPlayerMove } = useGameSettings();
  const { requestBotMove } = useGameVisuals();

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          commitPlayerMove({
            fen: FEN_AFTER_E4,
            uciMove: "e2e4",
            sanMove: "e4",
            gameOver: null,
          });
          requestBotMove(FEN_AFTER_E4);
        }}
      >
        Play e4
      </button>
      <button
        type="button"
        onClick={() => {
          commitPlayerMove({
            fen: FEN_AFTER_NF3,
            uciMove: "g1f3",
            sanMove: "Nf3",
            gameOver: null,
          });
          requestBotMove(FEN_AFTER_NF3);
        }}
      >
        Play Nf3
      </button>
    </div>
  );
};

const StripMaterialDriver: React.FC = () => {
  const { commitPlayerMove, setViewPly, startNewGame } = useGameSettings();

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          for (const step of CAPTURE_TIMELINE_STEPS) {
            commitPlayerMove({ ...step, gameOver: null });
          }
        }}
      >
        Commit Capture Sequence
      </button>
      <button type="button" onClick={() => setViewPly(0)}>
        View Ply 0
      </button>
      <button type="button" onClick={() => setViewPly(3)}>
        View Ply 3
      </button>
      <button type="button" onClick={() => setViewPly(5)}>
        View Ply 5
      </button>
      <button type="button" onClick={() => setViewPly(6)}>
        View Ply 6
      </button>
      <button type="button" onClick={() => setViewPly(null)}>
        View Live
      </button>
      <button
        type="button"
        onClick={() =>
          startNewGame({
            initialFen: CUSTOM_PROMOTION_START_FEN,
            playerColour: "White",
          })
        }
      >
        Start Promotion Endgame
      </button>
      <button
        type="button"
        onClick={() =>
          commitPlayerMove({
            fen: CUSTOM_PROMOTION_AFTER_FEN,
            uciMove: "e7e8q",
            sanMove: "e8=Q+",
            gameOver: null,
          })
        }
      >
        Promote e8=Q+
      </button>
    </div>
  );
};

function renderGame() {
  return render(
    <UiPreferencesProvider
      initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
    >
      <GameSettingsProvider>
        <GameVisualsProvider>
          <Game />
        </GameVisualsProvider>
      </GameSettingsProvider>
    </UiPreferencesProvider>,
  );
}

describe("PlayerStrip and bot-model routing", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends model='advanced' in POST /best_move when starting as Black with Advanced selected in NewGameModal", async () => {
    const user = userEvent.setup();
    const bestMoveRequests: BestMoveRequest[] = [];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as BestMoveRequest;
        bestMoveRequests.push(body);
        return jsonResponse(BOT_OPENING_E4_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    const headerBanner = screen.getByRole("banner");
    await user.click(
      within(headerBanner).getByRole("button", { name: "New Game" }),
    );

    const dialog = screen.getByRole("dialog", { name: "New Game" });
    await user.click(within(dialog).getByRole("button", { name: "Black" }));
    await user.click(within(dialog).getByRole("button", { name: "Advanced" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Start Game" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(bestMoveRequests).toEqual([
        { fen: startingPosition, model: "advanced" },
      ]);
    });

    expect(
      screen.getByRole("button", { name: "Bot difficulty" }),
    ).toHaveAttribute("data-bot-difficulty", "advanced");
  });

  it("routes mid-game bot replies to the difficulty selected in PlayerStrip while always routing Hints to 'advanced'", async () => {
    const user = userEvent.setup();
    const bestMoveRequests: BestMoveRequest[] = [];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as BestMoveRequest;
        bestMoveRequests.push(body);
        if (body.fen === startingPosition) {
          return jsonResponse(HINT_E4_PAYLOAD);
        }
        if (body.fen === FEN_AFTER_E4) {
          return jsonResponse(BOT_REPLY_E5_PAYLOAD);
        }
        if (body.fen === FEN_AFTER_NF3) {
          return jsonResponse(BOT_REPLY_NC6_PAYLOAD);
        }
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = renderGame();

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });

    const difficultyButton = screen.getByRole("button", {
      name: "Bot difficulty",
    });
    expect(difficultyButton).toHaveAttribute(
      "data-bot-difficulty",
      "intermediate",
    );

    // Request a Hint while on Intermediate -> must still route to "advanced"
    await user.click(hintButton);
    await waitFor(() => {
      expect(
        container.querySelector('[data-hint-arrow="true"]'),
      ).toBeInTheDocument();
    });
    expect(bestMoveRequests).toEqual([
      { fen: startingPosition, model: "advanced" },
    ]);

    // Switch difficulty in PlayerStrip from Intermediate -> Advanced:
    // the displayed advanced Hint arrow remains intact.
    await user.click(difficultyButton);
    await user.click(await screen.findByRole("menuitem", { name: "Advanced" }));
    expect(difficultyButton).toHaveAttribute("data-bot-difficulty", "advanced");
    expect(
      container.querySelector('[data-hint-arrow="true"]'),
    ).toBeInTheDocument();

    // Play 1. e4 -> clears Hint and sends bot reply request with model: "advanced"
    clickSquare(container, "e2");
    clickSquare(container, "e4");

    await waitFor(() => {
      expect(bestMoveRequests).toEqual([
        { fen: startingPosition, model: "advanced" },
        { fen: FEN_AFTER_E4, model: "advanced" },
      ]);
    });
    expect(
      container.querySelector('[data-hint-arrow="true"]'),
    ).not.toBeInTheDocument();

    // Wait for bot reply (1... e5) to finish and restore White's turn, then switch to Beginner
    await waitFor(() => {
      expect(difficultyButton).not.toBeDisabled();
    });
    await user.click(difficultyButton);
    await user.click(await screen.findByRole("menuitem", { name: "Beginner" }));
    expect(difficultyButton).toHaveAttribute("data-bot-difficulty", "beginner");

    // Play 2. Nf3 -> next bot reply request uses model: "beginner"
    clickSquare(container, "g1");
    clickSquare(container, "f3");

    await waitFor(() => {
      expect(bestMoveRequests).toEqual([
        { fen: startingPosition, model: "advanced" },
        { fen: FEN_AFTER_E4, model: "advanced" },
        { fen: FEN_AFTER_NF3, model: "beginner" },
      ]);
    });
  });

  it("does not abort an in-flight advanced Hint when switching difficulty via PlayerStrip, and routes the next bot move to the new difficulty", async () => {
    const user = userEvent.setup();
    const bestMoveRequests: BestMoveRequest[] = [];
    let resolveHintFetch: ((response: Response) => void) | undefined;
    let hintSignal: AbortSignal | undefined;

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return Promise.resolve(jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD));
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as BestMoveRequest;
        bestMoveRequests.push(body);
        if (body.fen === startingPosition) {
          hintSignal = init?.signal ?? undefined;
          return new Promise<Response>((resolve, reject) => {
            resolveHintFetch = resolve;
            init?.signal?.addEventListener(
              "abort",
              () => {
                reject(
                  new DOMException("The operation was aborted.", "AbortError"),
                );
              },
              { once: true },
            );
          });
        }
        if (body.fen === FEN_AFTER_E4) {
          return Promise.resolve(jsonResponse(BOT_REPLY_E5_PAYLOAD));
        }
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = renderGame();

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });

    // Trigger Hint while opponent is Intermediate -> request goes to "advanced"
    await user.click(hintButton);
    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-busy", "true");
    });
    expect(bestMoveRequests).toEqual([
      { fen: startingPosition, model: "advanced" },
    ]);

    // Switch opponent difficulty to Beginner via PlayerStrip while Hint is still pending
    const difficultyButton = screen.getByRole("button", {
      name: "Bot difficulty",
    });
    await user.click(difficultyButton);
    await user.click(await screen.findByRole("menuitem", { name: "Beginner" }));
    expect(difficultyButton).toHaveAttribute("data-bot-difficulty", "beginner");
    expect(hintSignal?.aborted).toBe(false);

    // Advanced hint completes and renders the hint arrow
    resolveHintFetch?.(jsonResponse(HINT_E4_PAYLOAD));
    await waitFor(() => {
      const arrow = container.querySelector('[data-hint-arrow="true"]');
      expect(arrow).toBeInTheDocument();
      expect(arrow).toHaveAttribute("data-hint-from", "e2");
      expect(arrow).toHaveAttribute("data-hint-to", "e4");
    });

    // Playing 1. e4 sends the bot reply request using the newly chosen "beginner" model
    clickSquare(container, "e2");
    clickSquare(container, "e4");

    await waitFor(() => {
      expect(bestMoveRequests).toEqual([
        { fen: startingPosition, model: "advanced" },
        { fen: FEN_AFTER_E4, model: "beginner" },
      ]);
    });
  });
});

describe("PlayerStrip thinking timer and captured material", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reveals the elapsed thinking timer at 1.5s, updates in tenths, and resets on completion", async () => {
    vi.useFakeTimers();

    let initialDeferred: ReturnType<
      typeof createAbortableDeferredResponse
    > | null = null;
    const bestMoveDeferreds: Array<
      ReturnType<typeof createAbortableDeferredResponse>
    > = [];

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        initialDeferred = createAbortableDeferredResponse(init?.signal);
        return initialDeferred.promise;
      }
      if (url.endsWith("/best_move")) {
        const deferred = createAbortableDeferredResponse(init?.signal);
        bestMoveDeferreds.push(deferred);
        return deferred.promise;
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <UiPreferencesProvider
        initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
      >
        <GameSettingsProvider>
          <GameVisualsProvider>
            <StripThinkingDriver />
            <PlayerStrip colour="Black" placement="top" />
            <PlayerStrip colour="White" placement="bottom" />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    await act(async () => {
      initialDeferred?.resolve(jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD));
    });

    const botStrip = container.querySelector<HTMLElement>(
      '[data-player-strip="top"]',
    )!;
    const playerStrip = container.querySelector<HTMLElement>(
      '[data-player-strip="bottom"]',
    )!;
    const difficultyButton = within(botStrip).getByRole("button", {
      name: "Bot difficulty",
    });

    expect(difficultyButton).not.toBeDisabled();
    expect(within(botStrip).queryByText("Thinking…")).not.toBeInTheDocument();

    // Start 1st bot think
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play e4" }));
    });

    expect(within(botStrip).getByText("Thinking…")).toBeInTheDocument();
    expect(
      within(playerStrip).queryByText("Thinking…"),
    ).not.toBeInTheDocument();
    expect(difficultyButton).toBeDisabled();
    expect(
      botStrip.querySelector('[data-thinking-timer="true"]'),
    ).not.toBeInTheDocument();

    // Still hidden just before the 1.5s threshold
    act(() => {
      vi.advanceTimersByTime(1400);
    });
    expect(
      botStrip.querySelector('[data-thinking-timer="true"]'),
    ).not.toBeInTheDocument();

    // Reveals at 1500ms with "1.5s"
    act(() => {
      vi.advanceTimersByTime(100);
    });
    const timerEl = botStrip.querySelector('[data-thinking-timer="true"]');
    expect(timerEl).toBeInTheDocument();
    expect(timerEl).toHaveTextContent("1.5s");
    expect(timerEl).toHaveAttribute("aria-hidden", "true");

    // Continues ticking in tenths of a second
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(
      botStrip.querySelector('[data-thinking-timer="true"]'),
    ).toHaveTextContent("2.3s");

    // Resolving the bot move hides the indicator & timer and re-enables difficulty switching
    await act(async () => {
      bestMoveDeferreds[0].resolve(jsonResponse(BOT_REPLY_E5_PAYLOAD));
    });
    expect(within(botStrip).queryByText("Thinking…")).not.toBeInTheDocument();
    expect(
      botStrip.querySelector('[data-thinking-timer="true"]'),
    ).not.toBeInTheDocument();
    expect(difficultyButton).not.toBeDisabled();

    // Subsequent bot think resets the elapsed timer from 0
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play Nf3" }));
    });
    expect(within(botStrip).getByText("Thinking…")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(
      botStrip.querySelector('[data-thinking-timer="true"]'),
    ).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(
      botStrip.querySelector('[data-thinking-timer="true"]'),
    ).toHaveTextContent("1.5s");

    await act(async () => {
      bestMoveDeferreds[1].resolve(jsonResponse(BOT_REPLY_NC6_PAYLOAD));
    });
    expect(within(botStrip).queryByText("Thinking…")).not.toBeInTheDocument();
  });

  it("renders consolidated role='img' captured-piece groups and updates them accurately across history replay", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <UiPreferencesProvider
        initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
      >
        <GameSettingsProvider>
          <GameVisualsProvider>
            <StripMaterialDriver />
            <PlayerStrip colour="Black" placement="top" />
            <PlayerStrip colour="White" placement="bottom" />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const blackStrip = container.querySelector<HTMLElement>(
      '[data-player-strip="top"]',
    )!;
    const whiteStrip = container.querySelector<HTMLElement>(
      '[data-player-strip="bottom"]',
    )!;

    // Starting position: no captured groups, no material advantage, White to move
    expect(within(whiteStrip).queryAllByRole("img")).toHaveLength(0);
    expect(within(blackStrip).queryAllByRole("img")).toHaveLength(0);
    expect(whiteStrip).toHaveAttribute("data-active-turn", "true");
    expect(blackStrip).toHaveAttribute("data-active-turn", "false");

    // Commit full capture sequence through ply 9 (5. Bxc6+):
    // White captured 1 Black Knight + 2 Black Pawns; Black captured 1 White Pawn -> White +4
    await user.click(
      screen.getByRole("button", { name: "Commit Capture Sequence" }),
    );

    const whiteCapturedGroup = within(whiteStrip).getByRole("group", {
      name: "Captured pieces",
    });
    const whitePieceImages = within(whiteCapturedGroup).getAllByRole("img");
    expect(whitePieceImages.map((el) => el.getAttribute("aria-label"))).toEqual(
      ["1 Black Knight", "2 Black Pawns"],
    );
    expect(whitePieceImages[0]).toHaveAttribute("data-captured-piece", "n");
    expect(whitePieceImages[0]).toHaveAttribute("data-captured-count", "1");
    expect(whitePieceImages[1]).toHaveAttribute("data-captured-piece", "p");
    expect(whitePieceImages[1]).toHaveAttribute("data-captured-count", "2");

    // Duplicate captured pawns collapse into a single role="img" group with 2 decorative <img> icons
    const pawnIcons = whitePieceImages[1].querySelectorAll("img");
    expect(pawnIcons).toHaveLength(2);
    for (const icon of pawnIcons) {
      expect(icon).toHaveAttribute("alt", "");
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }

    const whiteAdvantage = within(whiteStrip).getByLabelText(
      "Material advantage plus 4",
    );
    expect(whiteAdvantage).toHaveTextContent("+4");
    expect(whiteAdvantage).toHaveAttribute("data-material-advantage", "4");

    const blackCapturedGroup = within(blackStrip).getByRole("group", {
      name: "Captured pieces",
    });
    const blackPieceImages = within(blackCapturedGroup).getAllByRole("img");
    expect(blackPieceImages.map((el) => el.getAttribute("aria-label"))).toEqual(
      ["1 White Pawn"],
    );
    expect(
      blackStrip.querySelector("[data-material-advantage]"),
    ).not.toBeInTheDocument();
    expect(whiteStrip).toHaveAttribute("data-active-turn", "false");
    expect(blackStrip).toHaveAttribute("data-active-turn", "true");

    // Replay ply 3 (after 2. exd5): White has 1 Black Pawn (+1), Black has nothing
    await user.click(screen.getByRole("button", { name: "View Ply 3" }));
    expect(
      within(whiteStrip)
        .getAllByRole("img")
        .map((el) => el.getAttribute("aria-label")),
    ).toEqual(["1 Black Pawn"]);
    expect(
      within(whiteStrip).getByLabelText("Material advantage plus 1"),
    ).toHaveTextContent("+1");
    expect(within(blackStrip).queryAllByRole("img")).toHaveLength(0);

    // Replay ply 5 (after 3. dxc6): White has 2 Black Pawns (+2), Black still has nothing
    await user.click(screen.getByRole("button", { name: "View Ply 5" }));
    expect(
      within(whiteStrip)
        .getAllByRole("img")
        .map((el) => el.getAttribute("aria-label")),
    ).toEqual(["2 Black Pawns"]);
    expect(
      within(whiteStrip).getByLabelText("Material advantage plus 2"),
    ).toHaveTextContent("+2");
    expect(within(blackStrip).queryAllByRole("img")).toHaveLength(0);

    // Replay ply 6 (after 3... Nxc6): White has 2 Black Pawns (+1), Black has 1 White Pawn, White to move
    await user.click(screen.getByRole("button", { name: "View Ply 6" }));
    expect(
      within(whiteStrip)
        .getAllByRole("img")
        .map((el) => el.getAttribute("aria-label")),
    ).toEqual(["2 Black Pawns"]);
    expect(
      within(whiteStrip).getByLabelText("Material advantage plus 1"),
    ).toHaveTextContent("+1");
    expect(
      within(blackStrip)
        .getAllByRole("img")
        .map((el) => el.getAttribute("aria-label")),
    ).toEqual(["1 White Pawn"]);
    expect(whiteStrip).toHaveAttribute("data-active-turn", "true");
    expect(blackStrip).toHaveAttribute("data-active-turn", "false");

    // Replay ply 0: no captures, no advantage
    await user.click(screen.getByRole("button", { name: "View Ply 0" }));
    expect(within(whiteStrip).queryAllByRole("img")).toHaveLength(0);
    expect(within(blackStrip).queryAllByRole("img")).toHaveLength(0);
    expect(
      whiteStrip.querySelector("[data-material-advantage]"),
    ).not.toBeInTheDocument();

    // Return to live position: restores 1 Black Knight, 2 Black Pawns, and +4
    await user.click(screen.getByRole("button", { name: "View Live" }));
    expect(
      within(whiteStrip)
        .getAllByRole("img")
        .map((el) => el.getAttribute("aria-label")),
    ).toEqual(["1 Black Knight", "2 Black Pawns"]);
    expect(
      within(whiteStrip).getByLabelText("Material advantage plus 4"),
    ).toHaveTextContent("+4");
  });

  it("does not fabricate captured pieces on custom starting FENs or pawn promotions", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/legal_moves")) {
        return jsonResponse({ game_over: null, legal_moves: [] });
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <UiPreferencesProvider
        initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
      >
        <GameSettingsProvider>
          <GameVisualsProvider>
            <StripMaterialDriver />
            <PlayerStrip colour="Black" placement="top" />
            <PlayerStrip colour="White" placement="bottom" />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const blackStrip = container.querySelector<HTMLElement>(
      '[data-player-strip="top"]',
    )!;
    const whiteStrip = container.querySelector<HTMLElement>(
      '[data-player-strip="bottom"]',
    )!;

    await user.click(
      screen.getByRole("button", { name: "Start Promotion Endgame" }),
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    // Stripped custom FEN starts with zero captured pieces and White +1
    expect(within(whiteStrip).queryAllByRole("img")).toHaveLength(0);
    expect(within(blackStrip).queryAllByRole("img")).toHaveLength(0);
    expect(
      within(whiteStrip).getByLabelText("Material advantage plus 1"),
    ).toHaveTextContent("+1");

    // Promoting e7->e8=Q+ updates advantage to +9 without creating a phantom captured pawn
    await user.click(screen.getByRole("button", { name: "Promote e8=Q+" }));
    expect(within(whiteStrip).queryAllByRole("img")).toHaveLength(0);
    expect(within(blackStrip).queryAllByRole("img")).toHaveLength(0);
    expect(
      within(whiteStrip).getByLabelText("Material advantage plus 9"),
    ).toHaveTextContent("+9");
  });
});
