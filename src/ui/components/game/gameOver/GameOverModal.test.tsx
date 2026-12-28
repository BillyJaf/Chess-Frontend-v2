// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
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
import type {
  BestMoveRequest,
  BestMoveResponse,
  BotModel,
  GameOver,
  LegalMovesResponse,
} from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { GameVisualsProvider } from "../../../context/GameVisualsProvider";
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import { startingPosition } from "../../../utils/constants";
import GameOverModal, { type GameOverModalProps } from "./GameOverModal";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_AFTER_E4_E5 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";
const FEN_WHITE_CHECKMATE =
  "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4";
const FEN_STALEMATE = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
const CUSTOM_ENDGAME_FEN = "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1";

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
  resulting_legal_moves: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const ModalDriver: React.FC = () => {
  const {
    gameId,
    initialFen,
    playerColour,
    boardOrientation,
    botModel,
    timeline,
    termination,
    commitPlayerMove,
    commitBotMove,
    setBotModel,
    flipBoard,
    undoTurn,
    resign,
    startNewGame,
  } = useGameSettings();

  return (
    <div>
      <span data-testid="state-game-id">{gameId}</span>
      <span data-testid="state-initial-fen">{initialFen}</span>
      <span data-testid="state-player-colour">{playerColour}</span>
      <span data-testid="state-board-orientation">{boardOrientation}</span>
      <span data-testid="state-bot-model">{botModel}</span>
      <span data-testid="state-plies">{timeline.length - 1}</span>
      <span data-testid="state-termination">{termination?.kind ?? "none"}</span>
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
        Commit Ply 1
      </button>
      <button
        type="button"
        onClick={() =>
          commitBotMove({
            fen: FEN_AFTER_E4_E5,
            uciMove: "e7e5",
            sanMove: "e5",
            gameOver: null,
            legalMoves: {},
          })
        }
      >
        Commit Ply 2
      </button>
      <button
        type="button"
        onClick={() =>
          commitPlayerMove({
            fen: FEN_WHITE_CHECKMATE,
            uciMove: "d1f7",
            sanMove: "Qxf7#",
            gameOver: "White" as GameOver,
          })
        }
      >
        Commit White Checkmate
      </button>
      <button
        type="button"
        onClick={() =>
          commitPlayerMove({
            fen: FEN_STALEMATE,
            uciMove: "f6f7",
            sanMove: "Qf7",
            gameOver: "Stalemate" as GameOver,
          })
        }
      >
        Commit Stalemate
      </button>
      <button type="button" onClick={() => setBotModel("advanced" as BotModel)}>
        Set Model Advanced
      </button>
      <button type="button" onClick={() => flipBoard()}>
        Flip Board
      </button>
      <button type="button" onClick={() => undoTurn()}>
        Undo Turn
      </button>
      <button type="button" onClick={() => resign()}>
        Resign
      </button>
      <button
        type="button"
        onClick={() =>
          startNewGame({
            initialFen: CUSTOM_ENDGAME_FEN,
            playerColour: "White",
            botModel: "advanced",
          })
        }
      >
        Start Custom Advanced Game
      </button>
      <button type="button" onClick={() => startNewGame()}>
        Start Fresh Game
      </button>
    </div>
  );
};

function renderStandaloneModal(props: GameOverModalProps = {}) {
  return render(
    <GameSettingsProvider>
      <ModalDriver />
      <GameOverModal {...props} />
    </GameSettingsProvider>,
  );
}

describe("GameOverModal", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("stays closed during active play and renders win, loss, and draw summaries with stats", async () => {
    const user = userEvent.setup();
    renderStandaloneModal();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // 1. Win by checkmate after 3 plies (2 moves)
    await user.click(screen.getByRole("button", { name: "Commit Ply 1" }));
    await user.click(screen.getByRole("button", { name: "Commit Ply 2" }));
    await user.click(
      screen.getByRole("button", { name: "Commit White Checkmate" }),
    );

    const winDialog = await screen.findByRole("dialog", { name: "You Won!" });
    expect(
      winDialog.querySelector('[data-game-over-modal="true"]'),
    ).toHaveAttribute("data-outcome", "win");
    expect(within(winDialog).getByText("Checkmate")).toBeInTheDocument();

    const stats = winDialog.querySelector<HTMLElement>(
      '[data-game-over-stats="true"]',
    )!;
    expect(within(stats).getByTitle("3 plies")).toHaveTextContent("Moves2");
    expect(within(stats).getByText("Colour")).toBeInTheDocument();
    expect(within(stats).getByText("White")).toBeInTheDocument();
    expect(within(stats).getByText("Difficulty")).toBeInTheDocument();
    expect(within(stats).getByText("Intermediate")).toBeInTheDocument();

    // 2. Loss by resignation in a fresh game
    await user.click(
      within(winDialog).getByRole("button", { name: "Rematch" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Resign" }));
    const lossDialog = await screen.findByRole("dialog", { name: "Bot Won" });
    expect(
      lossDialog.querySelector('[data-game-over-modal="true"]'),
    ).toHaveAttribute("data-outcome", "loss");
    expect(within(lossDialog).getByText("Resignation")).toBeInTheDocument();

    // 3. Draw by stalemate
    await user.click(
      within(lossDialog).getByRole("button", { name: "Rematch" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Commit Stalemate" }));
    const drawDialog = await screen.findByRole("dialog", { name: "Draw" });
    expect(
      drawDialog.querySelector('[data-game-over-modal="true"]'),
    ).toHaveAttribute("data-outcome", "draw");
    expect(within(drawDialog).getByText("Stalemate")).toBeInTheDocument();
    expect(within(drawDialog).getByTitle("1 ply")).toHaveTextContent("Moves1");
  });

  it("dismisses via Review Board and Close while keeping termination, and re-opens on a later game-over", async () => {
    const user = userEvent.setup();
    renderStandaloneModal();

    // End game #1 after 1 move via checkmate
    await user.click(
      screen.getByRole("button", { name: "Commit White Checkmate" }),
    );
    const firstDialog = await screen.findByRole("dialog", { name: "You Won!" });

    // Review Board dismisses the dialog without clearing termination
    await user.click(
      within(firstDialog).getByRole("button", { name: "Review Board" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("state-termination")).toHaveTextContent(
      "backend",
    );

    // Undoing the final turn resumes play; ending the same game again creates a new termination and re-opens the modal
    await user.click(screen.getByRole("button", { name: "Undo Turn" }));
    expect(screen.getByTestId("state-termination")).toHaveTextContent("none");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Resign" }));
    const reopenedSameGame = await screen.findByRole("dialog", {
      name: "Bot Won",
    });
    expect(
      within(reopenedSameGame).getByText("Resignation"),
    ).toBeInTheDocument();

    // Close icon dismisses the dialog, and a later game-over in a new game re-opens it cleanly
    await user.click(
      within(reopenedSameGame).getByRole("button", { name: "Close" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("state-termination")).toHaveTextContent(
      "resignation",
    );

    await user.click(screen.getByRole("button", { name: "Start Fresh Game" }));
    await user.click(screen.getByRole("button", { name: "Commit Stalemate" }));
    expect(
      await screen.findByRole("dialog", { name: "Draw" }),
    ).toBeInTheDocument();
  });

  it("retains the finished game snapshot while open and during Rematch exit until the next game-over", async () => {
    const user = userEvent.setup();
    renderStandaloneModal();

    // Play 3 plies (2 moves) on Intermediate, then resign
    await user.click(screen.getByRole("button", { name: "Commit Ply 1" }));
    await user.click(screen.getByRole("button", { name: "Commit Ply 2" }));
    await user.click(screen.getByRole("button", { name: "Commit Ply 1" }));
    await user.click(screen.getByRole("button", { name: "Resign" }));

    const dialog = await screen.findByRole("dialog", { name: "Bot Won" });
    expect(within(dialog).getByTitle("3 plies")).toHaveTextContent("Moves2");
    expect(within(dialog).getByText("Intermediate")).toBeInTheDocument();

    // Mutating botModel while the same termination is active preserves the frozen snapshot
    fireEvent.click(
      screen.getByRole("button", { name: "Set Model Advanced", hidden: true }),
    );
    expect(screen.getByTestId("state-bot-model")).toHaveTextContent("advanced");
    expect(within(dialog).getByText("Intermediate")).toBeInTheDocument();
    expect(within(dialog).queryByText("Advanced")).not.toBeInTheDocument();

    // Clicking Rematch resets termination and timeline immediately while the exiting dialog retains the snapshot
    fireEvent.click(within(dialog).getByRole("button", { name: "Rematch" }));
    expect(screen.getByTestId("state-termination")).toHaveTextContent("none");
    expect(screen.getByTestId("state-plies")).toHaveTextContent("0");
    expect(within(dialog).getByText("Bot Won")).toBeInTheDocument();
    expect(within(dialog).getByTitle("3 plies")).toHaveTextContent("Moves2");
    expect(within(dialog).getByText("Intermediate")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Commit Ply 1" }));
    await user.click(screen.getByRole("button", { name: "Resign" }));

    const nextDialog = await screen.findByRole("dialog", { name: "Bot Won" });
    expect(within(nextDialog).getByTitle("1 ply")).toHaveTextContent("Moves1");
    expect(within(nextDialog).getByText("Advanced")).toBeInTheDocument();
  });

  it("swaps sides and resets orientation while preserving custom FEN and bot model, and notifies New Game callback", async () => {
    const user = userEvent.setup();
    const onOpenNewGame = vi.fn();
    renderStandaloneModal({ onOpenNewGame });

    // Start a custom-FEN Advanced game as White, then flip the board so orientation diverges from playerColour
    await user.click(
      screen.getByRole("button", { name: "Start Custom Advanced Game" }),
    );
    await user.click(screen.getByRole("button", { name: "Flip Board" }));
    expect(screen.getByTestId("state-player-colour")).toHaveTextContent(
      "White",
    );
    expect(screen.getByTestId("state-board-orientation")).toHaveTextContent(
      "Black",
    );

    const gameIdBeforeSwap = Number(
      screen.getByTestId("state-game-id").textContent,
    );

    await user.click(screen.getByRole("button", { name: "Resign" }));
    const firstDialog = await screen.findByRole("dialog", { name: "Bot Won" });

    // Swap Sides -> becomes Black with Black orientation, preserving custom FEN and Advanced model
    await user.click(
      within(firstDialog).getByRole("button", { name: "Swap Sides" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(Number(screen.getByTestId("state-game-id").textContent)).toBe(
      gameIdBeforeSwap + 1,
    );
    expect(screen.getByTestId("state-player-colour")).toHaveTextContent(
      "Black",
    );
    expect(screen.getByTestId("state-board-orientation")).toHaveTextContent(
      "Black",
    );
    expect(screen.getByTestId("state-initial-fen")).toHaveTextContent(
      CUSTOM_ENDGAME_FEN,
    );
    expect(screen.getByTestId("state-bot-model")).toHaveTextContent("advanced");

    // End the Black game and Swap Sides again -> returns to White with White orientation
    await user.click(screen.getByRole("button", { name: "Resign" }));
    const secondDialog = await screen.findByRole("dialog", { name: "Bot Won" });
    expect(within(secondDialog).getByText("Black")).toBeInTheDocument();

    await user.click(
      within(secondDialog).getByRole("button", { name: "Swap Sides" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("state-player-colour")).toHaveTextContent(
      "White",
    );
    expect(screen.getByTestId("state-board-orientation")).toHaveTextContent(
      "White",
    );

    // Clicking New Game dismisses GameOverModal and invokes onOpenNewGame
    await user.click(screen.getByRole("button", { name: "Resign" }));
    const thirdDialog = await screen.findByRole("dialog", { name: "Bot Won" });
    await user.click(
      within(thirdDialog).getByRole("button", { name: "New Game" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(onOpenNewGame).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("state-termination")).toHaveTextContent(
      "resignation",
    );
  });

  it("triggers POST /best_move with the preserved bot model when swapping from White to Black", async () => {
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
        return jsonResponse(BOT_OPENING_E4_PAYLOAD);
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
            <ModalDriver />
            <GameOverModal />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    await user.click(
      screen.getByRole("button", { name: "Set Model Advanced" }),
    );
    await user.click(screen.getByRole("button", { name: "Resign" }));

    const dialog = await screen.findByRole("dialog", { name: "Bot Won" });
    await user.click(
      within(dialog).getByRole("button", { name: "Swap Sides" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(bestMoveRequests).toEqual([
        { fen: startingPosition, model: "advanced" },
      ]);
    });
    expect(screen.getByTestId("state-player-colour")).toHaveTextContent(
      "Black",
    );
    expect(screen.getByTestId("state-plies")).toHaveTextContent("1");
  });
});
