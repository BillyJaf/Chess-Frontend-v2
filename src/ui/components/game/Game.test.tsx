// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LegalMovesResponse } from "../../../api/types";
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
