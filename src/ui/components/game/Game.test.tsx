// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../../App";
import type { BestMoveResponse, LegalMovesResponse } from "../../../api/types";
import { useGameSettings } from "../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../context/GameSettingsProvider";
import { GameVisualsProvider } from "../../context/GameVisualsProvider";
import { UiPreferencesProvider } from "../../context/UiPreferencesContext";
import Game from "./Game";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_CHECKMATE =
  "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";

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

function dispatchBeforeUnload(): Event {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

const GameDriver: React.FC = () => {
  const {
    commitPlayerMove,
    resign,
    undoTurn,
    setViewPly,
    startNewGame,
    timeline,
    termination,
  } = useGameSettings();

  return (
    <div>
      <span data-testid="timeline-length">{timeline.length}</span>
      <span data-testid="termination-kind">{termination?.kind ?? "none"}</span>
      <button
        type="button"
        onClick={() =>
          commitPlayerMove({
            fen: FEN_AFTER_E4,
            uciMove: "e2e4",
            sanMove: "e4",
            gameOver: null,
          })
        }
      >
        Commit Ongoing Move
      </button>
      <button
        type="button"
        onClick={() =>
          commitPlayerMove({
            fen: FEN_CHECKMATE,
            uciMove: "d8h4",
            sanMove: "Qh4#",
            gameOver: "Black",
          })
        }
      >
        Commit Checkmate Move
      </button>
      <button type="button" onClick={() => setViewPly(0)}>
        View Ply 0
      </button>
      <button type="button" onClick={() => undoTurn()}>
        Undo Turn
      </button>
      <button type="button" onClick={() => resign()}>
        Resign Game
      </button>
      <button type="button" onClick={() => startNewGame()}>
        Start Fresh Game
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
          <GameDriver />
          <Game />
        </GameVisualsProvider>
      </GameSettingsProvider>
    </UiPreferencesProvider>,
  );
}

describe("Game beforeunload guard", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("prompts only while moves exist in an ongoing game, and clears on game over, undo to ply 0, or new game", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderGame();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    // Ply 0: reloads immediately without prompt
    expect(screen.getByTestId("timeline-length")).toHaveTextContent("1");
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    // After at least one move in an ongoing game: triggers browser confirmation
    await user.click(
      screen.getByRole("button", { name: "Commit Ongoing Move" }),
    );
    expect(screen.getByTestId("timeline-length")).toHaveTextContent("2");
    expect(screen.getByTestId("termination-kind")).toHaveTextContent("none");
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    // Viewing ply 0 in replay mode during an ongoing game still protects the active game
    await user.click(screen.getByRole("button", { name: "View Ply 0" }));
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    // Undoing back to ply 0 disables the guard
    await user.click(screen.getByRole("button", { name: "Undo Turn" }));
    expect(screen.getByTestId("timeline-length")).toHaveTextContent("1");
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    // Commit move again -> guard re-enabled; starting a new game mid-game disables it
    await user.click(
      screen.getByRole("button", { name: "Commit Ongoing Move" }),
    );
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    await user.click(screen.getByRole("button", { name: "Start Fresh Game" }));
    await waitFor(() => {
      expect(screen.getByTestId("timeline-length")).toHaveTextContent("1");
    });
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    // Commit move again -> guard re-enabled; resignation -> guard disabled
    await user.click(
      screen.getByRole("button", { name: "Commit Ongoing Move" }),
    );
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    await user.click(screen.getByRole("button", { name: "Resign Game" }));
    expect(screen.getByTestId("termination-kind")).toHaveTextContent(
      "resignation",
    );
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    // Rematch via GameOverModal -> ply 0 (disabled), then backend game over (checkmate) -> disabled
    await user.click(screen.getByRole("button", { name: "Rematch" }));
    await waitFor(() => {
      expect(screen.getByTestId("timeline-length")).toHaveTextContent("1");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    await user.click(
      screen.getByRole("button", { name: "Commit Checkmate Move" }),
    );
    expect(screen.getByTestId("timeline-length")).toHaveTextContent("2");
    expect(screen.getByTestId("termination-kind")).toHaveTextContent("backend");
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
  });
});

describe("Game keyboard handling without global shortcuts", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("ignores removed global single-key shortcuts and omits Keyboard Shortcuts from AppearancePopover", async () => {
    const user = userEvent.setup();
    const onOpenNewGame = vi.fn();
    let bestMoveCalls = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        bestMoveCalls += 1;
        return jsonResponse(HINT_E4_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <UiPreferencesProvider
        initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
      >
        <GameSettingsProvider>
          <GameVisualsProvider>
            <GameDriver />
            <Game onOpenNewGame={onOpenNewGame} />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });

    // Global keys on initial live position must be no-ops
    await user.keyboard("f");
    expect(screen.getByRole("button", { name: "Flip" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await user.keyboard("h");
    expect(bestMoveCalls).toBe(0);
    expect(hintButton).toHaveAttribute("aria-pressed", "false");

    await user.keyboard("n");
    expect(onOpenNewGame).not.toHaveBeenCalled();

    await user.keyboard("?");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Commit a move so Undo and replay controls are enabled; arrow/Home/End/Z keys must still be no-ops
    await user.click(
      screen.getByRole("button", { name: "Commit Ongoing Move" }),
    );
    expect(screen.getByTestId("timeline-length")).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "Undo" })).not.toBeDisabled();

    await user.keyboard("{ArrowLeft}{Home}{ArrowRight}{End}z");
    expect(screen.getByTestId("timeline-length")).toHaveTextContent("2");
    expect(
      screen.queryByRole("button", { name: /back to live/i }),
    ).not.toBeInTheDocument();

    cleanup();

    // Full App check: AppearancePopover has no Keyboard Shortcuts entry and N/? open no modals
    render(<App />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toBeInTheDocument();
    });

    await user.keyboard("n?");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Appearance settings" }),
    );
    const appearanceDialog = screen.getByRole("dialog", {
      name: "Appearance settings",
    });
    expect(
      within(appearanceDialog).queryByRole("button", {
        name: /keyboard shortcuts/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("layers Escape so resign confirmation and overlays close without wiping an active Hint", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        return jsonResponse(HINT_E4_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toBeInTheDocument();
      expect(hintButton).not.toBeDisabled();
    });

    // 1. Show Hint, then open inline Resign confirmation
    await user.click(hintButton);
    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-pressed", "true");
    });

    await user.click(screen.getByRole("button", { name: "Resign" }));
    expect(
      screen.getByRole("group", { name: "Confirm resignation" }),
    ).toBeInTheDocument();

    // First Escape cancels only the Resign confirmation row; Hint remains visible
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("group", { name: "Confirm resignation" }),
    ).not.toBeInTheDocument();
    expect(hintButton).toHaveAttribute("aria-pressed", "true");

    // 2. Open Export menu while Hint is visible -> Escape closes only the menu
    await user.click(screen.getByRole("button", { name: "Copy FEN or PGN" }));
    expect(await screen.findByRole("menu")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    expect(hintButton).toHaveAttribute("aria-pressed", "true");

    // 3. Open AppearancePopover while Hint is visible -> Escape closes only the popover
    await user.click(
      screen.getByRole("button", { name: "Appearance settings" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Appearance settings" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Appearance settings" }),
      ).not.toBeInTheDocument();
    });
    expect(hintButton).toHaveAttribute("aria-pressed", "true");

    // 4. Open NewGameModal while Hint is visible -> Escape closes only the dialog
    await user.click(
      within(screen.getByRole("banner")).getByRole("button", {
        name: "New Game",
      }),
    );
    expect(
      screen.getByRole("dialog", { name: "New Game" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "New Game" }),
      ).not.toBeInTheDocument();
    });
    expect(hintButton).toHaveAttribute("aria-pressed", "true");

    // 5. With no overlay or confirm row open, Escape clears the visible Hint
    await user.keyboard("{Escape}");
    expect(hintButton).toHaveAttribute("aria-pressed", "false");

    // 6. Reverse registration order: open Resign confirmation first, then restore Hint
    await user.click(screen.getByRole("button", { name: "Resign" }));
    expect(
      screen.getByRole("group", { name: "Confirm resignation" }),
    ).toBeInTheDocument();

    await user.click(hintButton);
    expect(hintButton).toHaveAttribute("aria-pressed", "true");

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("group", { name: "Confirm resignation" }),
    ).not.toBeInTheDocument();
    expect(hintButton).toHaveAttribute("aria-pressed", "true");

    await user.keyboard("{Escape}");
    expect(hintButton).toHaveAttribute("aria-pressed", "false");
  });
});
