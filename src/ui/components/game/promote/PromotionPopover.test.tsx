// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GameSettingsContext,
  INITIAL_BACKEND_HEALTH,
  type GameSettings,
} from "../../../context/GameSettingsContext";
import {
  GameVisualsContext,
  type VisualPosition,
} from "../../../context/GameVisualsContext";
import type { LegalMoves, PlayerColour } from "../../../types/types";
import { fenStringToVisualFen } from "../../../utils/helpers";
import PromotionPopover from "./PromotionPopover";

const PROMO_FEN = "4k3/4P3/8/8/8/8/8/4K3 w - - 0 1";
const RESULTING_QUEEN_FEN = "4k2Q/8/8/8/8/8/8/4K3 b - - 0 1";
const RESULTING_ROOK_FEN = "4k2R/8/8/8/8/8/8/4K3 b - - 0 1";
const RESULTING_BISHOP_FEN = "4k2B/8/8/8/8/8/8/4K3 b - - 0 1";
const RESULTING_KNIGHT_FEN = "4k2N/8/8/8/8/8/8/4K3 b - - 0 1";

function createPromotionLegalMoves(queenCheckmate = false): LegalMoves {
  return {
    e7: [
      {
        endSquare: "e8q",
        resultingFEN: RESULTING_QUEEN_FEN,
        sanMove: queenCheckmate ? "e8=Q#" : "e8=Q",
        gameOver: queenCheckmate ? "White" : null,
      },
      {
        endSquare: "e8r",
        resultingFEN: RESULTING_ROOK_FEN,
        sanMove: "e8=R",
        gameOver: null,
      },
      {
        endSquare: "e8b",
        resultingFEN: RESULTING_BISHOP_FEN,
        sanMove: "e8=B",
        gameOver: null,
      },
      {
        endSquare: "e8n",
        resultingFEN: RESULTING_KNIGHT_FEN,
        sanMove: "e8=N",
        gameOver: null,
      },
    ],
  };
}

interface RenderPopoverOptions {
  visualPromotionMove?: string | null;
  boardOrientation?: PlayerColour;
  playerColour?: PlayerColour;
  queenCheckmate?: boolean;
}

function renderPromotionPopover(options: RenderPopoverOptions = {}) {
  const {
    visualPromotionMove = "e7e8q",
    boardOrientation = "White",
    playerColour = "White",
    queenCheckmate = false,
  } = options;

  const commitPlayerMove = vi.fn();
  const requestBotMove = vi.fn();
  const setVisualPromotionMove = vi.fn();
  const setVisualFEN = vi.fn();
  const legalMoves = createPromotionLegalMoves(queenCheckmate);

  const entry = {
    ply: 0,
    fen: PROMO_FEN,
    uciMove: null,
    sanMove: null,
    gameOver: null,
    legalMoves,
  };

  const settingsValue: GameSettings = {
    gameId: 1,
    initialFen: PROMO_FEN,
    playerColour,
    boardOrientation,
    botModel: "intermediate",
    timeline: [entry],
    viewPly: null,
    termination: null,
    failedRequest: null,
    retryNonce: 0,
    apiError: null,
    backendHealth: INITIAL_BACKEND_HEALTH,
    currentGameState: {
      gameOver: null,
      uciMove: null,
      sanMove: null,
      fen: PROMO_FEN,
      legalMoves,
    },
    displayedEntry: entry,
    isViewingHistory: false,
    gameHistory: [],
    undoTargetPly: null,
    canUndo: false,
    startNewGame: vi.fn(),
    commitPlayerMove,
    commitBotMove: vi.fn(),
    attachLegalMoves: vi.fn(),
    setBotModel: vi.fn(),
    setBoardOrientation: vi.fn(),
    flipBoard: vi.fn(),
    setViewPly: vi.fn(),
    undoTurn: vi.fn(),
    resign: vi.fn(),
    recordFailedRequest: vi.fn(),
    retryFailedRequest: vi.fn(),
    setApiError: vi.fn(),
    setBackendChecking: vi.fn(),
    reportBackendHealthy: vi.fn(),
    reportBackendOffline: vi.fn(),
    reportBackendError: vi.fn(),
    registerRetryLastRequest: vi.fn(),
    triggerRetryLastRequest: vi.fn(),
  };

  const visualsValue: VisualPosition = {
    visualFEN: fenStringToVisualFen(PROMO_FEN, boardOrientation),
    setVisualFEN,
    visualLegalMoves: legalMoves,
    selectedSquare: null,
    setSelectedSquare: vi.fn(),
    visualPromotionMove,
    setVisualPromotionMove,
    requestBotMove,
    retryLastRequest: vi.fn(),
    botThinking: false,
    hintMove: null,
    hintSan: null,
    hintLoading: false,
    canRequestHint: true,
    toggleHint: vi.fn(),
    clearHint: vi.fn(),
    undoMove: vi.fn(),
    resignGame: vi.fn(),
  };

  const view = render(
    <GameSettingsContext.Provider value={settingsValue}>
      <GameVisualsContext.Provider value={visualsValue}>
        <div data-testid="outside-element">Outside</div>
        <PromotionPopover />
      </GameVisualsContext.Provider>
    </GameSettingsContext.Provider>,
  );

  return {
    ...view,
    commitPlayerMove,
    requestBotMove,
    setVisualPromotionMove,
    setVisualFEN,
  };
}

describe("PromotionPopover", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders nothing when visualPromotionMove is null", () => {
    renderPromotionPopover({ visualPromotionMove: null });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders the 4 promotion choices anchored to the target square and focuses Queen on open", () => {
    renderPromotionPopover({
      visualPromotionMove: "e7e8q",
      boardOrientation: "White",
    });

    const dialog = screen.getByRole("dialog", {
      name: "Choose promotion piece for e8",
    });
    expect(dialog).toHaveAttribute("data-promotion-square", "e8");
    expect(dialog).toHaveAttribute("data-promotion-direction", "down");

    const queenBtn = screen.getByRole("button", {
      name: "Promote to White Queen (Q)",
    });
    expect(queenBtn).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Promote to White Rook (R)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Promote to White Bishop (B)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Promote to White Knight (N)" }),
    ).toBeInTheDocument();
  });

  it("supports Q/R/B/N keyboard shortcuts and ignores modified combos", async () => {
    const user = userEvent.setup();
    const { commitPlayerMove, requestBotMove, setVisualPromotionMove } =
      renderPromotionPopover();

    // Modified shortcut (Ctrl+R) must be ignored
    await user.keyboard("{Control>}r{/Control}");
    expect(commitPlayerMove).not.toHaveBeenCalled();

    // Pressing N commits Knight underpromotion and triggers bot move
    await user.keyboard("n");

    expect(setVisualPromotionMove).toHaveBeenCalledWith(null);
    expect(commitPlayerMove).toHaveBeenCalledWith({
      gameOver: null,
      uciMove: "e7e8n",
      sanMove: "e8=N",
      fen: RESULTING_KNIGHT_FEN,
    });
    expect(requestBotMove).toHaveBeenCalledWith(RESULTING_KNIGHT_FEN);
  });

  it("omits requestBotMove when the chosen promotion delivers checkmate", async () => {
    const user = userEvent.setup();
    const { commitPlayerMove, requestBotMove, setVisualPromotionMove } =
      renderPromotionPopover({ queenCheckmate: true });

    await user.keyboard("Q");

    expect(setVisualPromotionMove).toHaveBeenCalledWith(null);
    expect(commitPlayerMove).toHaveBeenCalledWith({
      gameOver: "White",
      uciMove: "e7e8q",
      sanMove: "e8=Q#",
      fen: RESULTING_QUEEN_FEN,
    });
    expect(requestBotMove).not.toHaveBeenCalled();
  });

  it("cycles focus with ArrowDown and ArrowUp in both down and up anchor directions", async () => {
    const user = userEvent.setup();

    // Downward column (White orientation promoting to e8)
    renderPromotionPopover({ boardOrientation: "White" });
    const queenDown = screen.getByRole("button", {
      name: "Promote to White Queen (Q)",
    });
    const rookDown = screen.getByRole("button", {
      name: "Promote to White Rook (R)",
    });
    const bishopDown = screen.getByRole("button", {
      name: "Promote to White Bishop (B)",
    });
    const knightDown = screen.getByRole("button", {
      name: "Promote to White Knight (N)",
    });

    expect(queenDown).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(rookDown).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(bishopDown).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(knightDown).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(queenDown).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(knightDown).toHaveFocus();

    cleanup();

    // Upward column (Black orientation promoting to e8 -> row 7, direction="up")
    renderPromotionPopover({ boardOrientation: "Black" });
    const dialogUp = screen.getByRole("dialog", {
      name: "Choose promotion piece for e8",
    });
    expect(dialogUp).toHaveAttribute("data-promotion-direction", "up");

    const queenUp = screen.getByRole("button", {
      name: "Promote to White Queen (Q)",
    });
    const rookUp = screen.getByRole("button", {
      name: "Promote to White Rook (R)",
    });
    const knightUp = screen.getByRole("button", {
      name: "Promote to White Knight (N)",
    });

    expect(queenUp).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(rookUp).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(queenUp).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(knightUp).toHaveFocus();
  });

  it("commits promotion when clicking a piece button", async () => {
    const user = userEvent.setup();
    const { commitPlayerMove, requestBotMove, setVisualPromotionMove } =
      renderPromotionPopover();

    await user.click(
      screen.getByRole("button", { name: "Promote to White Rook (R)" }),
    );

    expect(setVisualPromotionMove).toHaveBeenCalledWith(null);
    expect(commitPlayerMove).toHaveBeenCalledWith({
      gameOver: null,
      uciMove: "e7e8r",
      sanMove: "e8=R",
      fen: RESULTING_ROOK_FEN,
    });
    expect(requestBotMove).toHaveBeenCalledWith(RESULTING_ROOK_FEN);
  });

  it("cancels on Escape and outside pointerdown, restoring visualFEN", async () => {
    const user = userEvent.setup();
    const { commitPlayerMove, setVisualPromotionMove, setVisualFEN } =
      renderPromotionPopover({ boardOrientation: "White" });

    // Pointer-down inside the dialog does not cancel
    fireEvent.pointerDown(
      screen.getByRole("dialog", { name: "Choose promotion piece for e8" }),
    );
    expect(setVisualPromotionMove).not.toHaveBeenCalled();

    // Pressing Escape cancels and restores visualFEN
    await user.keyboard("{Escape}");
    expect(setVisualPromotionMove).toHaveBeenCalledWith(null);
    expect(setVisualFEN).toHaveBeenCalledWith(
      fenStringToVisualFen(PROMO_FEN, "White"),
    );
    expect(commitPlayerMove).not.toHaveBeenCalled();

    setVisualPromotionMove.mockClear();
    setVisualFEN.mockClear();

    // Outside pointer-down cancels cleanly
    fireEvent.pointerDown(screen.getByTestId("outside-element"));
    expect(setVisualPromotionMove).toHaveBeenCalledWith(null);
    expect(setVisualFEN).toHaveBeenCalledWith(
      fenStringToVisualFen(PROMO_FEN, "White"),
    );
    expect(commitPlayerMove).not.toHaveBeenCalled();
  });
});
