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
import type {
  BestMoveResponse,
  LegalMovesResponse,
} from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { GameVisualsProvider } from "../../../context/GameVisualsProvider";
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import { startingPosition } from "../../../utils/constants";
import GameSidebar, { type GameSidebarProps } from "./GameSidebar";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_AFTER_E4_E5 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";
const FEN_AFTER_NF3 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
const FEN_AFTER_NF3_NC6 =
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
  resulting_fen: FEN_AFTER_NF3_NC6,
  resulting_legal_moves: [
    {
      uci_move: "f1b5",
      san_move: "Bb5",
      resulting_fen:
        "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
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

const SidebarDriver: React.FC = () => {
  const { commitPlayerMove, displayedEntry, gameId } = useGameSettings();
  const { requestBotMove } = useGameVisuals();

  return (
    <div>
      <span data-testid="driver-ply">{displayedEntry.ply}</span>
      <span data-testid="driver-game-id">{gameId}</span>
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

function renderSidebar(props: GameSidebarProps = {}) {
  return render(
    <UiPreferencesProvider
      initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
    >
      <GameSettingsProvider>
        <GameVisualsProvider>
          <SidebarDriver />
          <GameSidebar {...props} />
        </GameVisualsProvider>
      </GameSettingsProvider>
    </UiPreferencesProvider>,
  );
}

describe("GameSidebar", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("blocks destructive dismissal on initial load failure and recovers via Retry", async () => {
    const user = userEvent.setup();
    let legalMovesCalls = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        legalMovesCalls += 1;
        if (legalMovesCalls === 1) {
          throw new TypeError("Failed to fetch");
        }
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSidebar();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-status-banner", "error");
    expect(alert).toHaveAttribute("data-error-kind", "initial");
    expect(
      within(alert).getByText("Engine Request Failed"),
    ).toBeInTheDocument();

    // Regression guard for Module 1: no destructive Dismiss/Close button exists.
    expect(
      within(alert).queryByRole("button", { name: /dismiss|close/i }),
    ).not.toBeInTheDocument();
    expect(
      within(alert).queryByRole("button", { name: /undo move/i }),
    ).not.toBeInTheDocument();

    const retryButton = within(alert).getByRole("button", { name: /retry/i });
    await user.click(retryButton);

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(legalMovesCalls).toBe(2);
    expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
  });

  it("offers Retry and Undo Move on bot_move failure and recovers cleanly via Retry", async () => {
    const user = userEvent.setup();
    let bestMoveCalls = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        bestMoveCalls += 1;
        if (bestMoveCalls === 1) {
          return jsonResponse({ error: "Engine timeout" }, 503);
        }
        return jsonResponse(BOT_REPLY_E5_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSidebar();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    await user.click(screen.getByRole("button", { name: "Play e4" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-error-kind", "bot_move");
    expect(within(alert).getByText("Bot Move Failed")).toBeInTheDocument();
    expect(within(alert).getByText("Engine timeout")).toBeInTheDocument();
    expect(
      within(alert).queryByRole("button", { name: /dismiss|close/i }),
    ).not.toBeInTheDocument();

    expect(
      within(alert).getByRole("button", { name: /undo move/i }),
    ).toBeInTheDocument();

    await user.click(within(alert).getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(bestMoveCalls).toBe(2);
    expect(
      screen.getByRole("button", { name: "Move 1, Black: e5" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
  });

  it("recovers from bot_move failure via Undo Move without soft-locking", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        throw new TypeError("Network offline");
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSidebar();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    await user.click(screen.getByRole("button", { name: "Play e4" }));

    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: /undo move/i }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(screen.getByText("No moves yet")).toBeInTheDocument();
    expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
    // Cached ply-0 legal moves remain active, so Hint is enabled again.
    expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
  });

  it("navigates move history via transport buttons, move list cells, and Back to Live", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { fen?: string };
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

    renderSidebar();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    await user.click(screen.getByRole("button", { name: "Play e4" }));
    await screen.findByRole("button", { name: "Move 1, Black: e5" });

    await user.click(screen.getByRole("button", { name: "Play Nf3" }));
    await screen.findByRole("button", { name: "Move 2, Black: Nc6" });

    const firstBtn = screen.getByRole("button", { name: "First position" });
    const prevBtn = screen.getByRole("button", { name: "Previous move" });
    const nextBtn = screen.getByRole("button", { name: "Next move" });
    const lastBtn = screen.getByRole("button", { name: "Latest move" });

    expect(firstBtn).not.toBeDisabled();
    expect(prevBtn).not.toBeDisabled();
    expect(nextBtn).toBeDisabled();
    expect(lastBtn).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Back to Live" }),
    ).not.toBeInTheDocument();

    // Step back one ply to 2. Nf3 (Ply 3 of 4)
    await user.click(prevBtn);
    expect(screen.getByText("Viewing 2. Nf3")).toBeInTheDocument();
    expect(screen.getByText("Ply 3 of 4")).toBeInTheDocument();
    expect(screen.getByTestId("driver-ply")).toHaveTextContent("3");
    expect(nextBtn).not.toBeDisabled();
    expect(lastBtn).not.toBeDisabled();

    // Jump to start (Ply 0 of 4)
    await user.click(firstBtn);
    expect(screen.getByText("Starting position")).toBeInTheDocument();
    expect(screen.getByText("Ply 0 of 4")).toBeInTheDocument();
    expect(firstBtn).toBeDisabled();
    expect(prevBtn).toBeDisabled();

    // Step forward one ply to 1. e4 (Ply 1 of 4)
    await user.click(nextBtn);
    expect(screen.getByText("Viewing 1. e4")).toBeInTheDocument();
    expect(screen.getByText("Ply 1 of 4")).toBeInTheDocument();

    // Jump directly to 1... e5 via MoveList click
    const e5Button = screen.getByRole("button", { name: "Move 1, Black: e5" });
    await user.click(e5Button);
    expect(screen.getByText("Viewing 1... e5")).toBeInTheDocument();
    expect(screen.getByText("Ply 2 of 4")).toBeInTheDocument();
    expect(e5Button).toHaveAttribute("aria-current", "step");

    // Return to live position
    await user.click(screen.getByRole("button", { name: "Back to Live" }));
    expect(
      screen.queryByRole("button", { name: "Back to Live" }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("driver-ply")).toHaveTextContent("4");
    expect(nextBtn).toBeDisabled();
    expect(lastBtn).toBeDisabled();
  });

  it("delegates New Game on the game-over banner and supports Rematch without mounting a duplicate modal", async () => {
    const user = userEvent.setup();
    const onOpenNewGame = vi.fn();

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { fen?: string };
        expect(body.fen).toBe(startingPosition);
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderSidebar({ onOpenNewGame });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    await user.click(screen.getByRole("button", { name: /resign/i }));
    await user.click(screen.getByRole("button", { name: /confirm\?/i }));

    expect(screen.getByText("Bot Won · Resignation")).toBeInTheDocument();

    // Clicking New Game calls the parent callback and never opens an inline dialog.
    await user.click(screen.getByRole("button", { name: "New Game" }));
    expect(onOpenNewGame).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Rematch starts a fresh game cleanly.
    const prevGameId = Number(screen.getByTestId("driver-game-id").textContent);
    await user.click(screen.getByRole("button", { name: "Rematch" }));

    await waitFor(() => {
      expect(Number(screen.getByTestId("driver-game-id").textContent)).toBe(
        prevGameId + 1,
      );
      expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
    });
  });
});
