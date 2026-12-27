// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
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
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import type {
  LegalMoves,
  LocalTermination,
  PlayerColour,
} from "../../../types/types";
import { startingPosition } from "../../../utils/constants";
import { fenStringToVisualFen } from "../../../utils/helpers";
import PieceBoard from "./PieceBoard";

const FEN_AFTER_E3 =
  "rnbqkbnr/pppppppp/8/8/8/4P3/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";

const PROMO_FEN = "4k3/4P3/8/8/8/8/8/4K3 w - - 0 1";
const PROMO_RESULT_FEN = "4k2Q/8/8/8/8/8/8/4K3 b - - 0 1";

const DEFAULT_LEGAL_MOVES: LegalMoves = {
  e2: [
    {
      endSquare: "e3",
      resultingFEN: FEN_AFTER_E3,
      sanMove: "e3",
      gameOver: null,
    },
    {
      endSquare: "e4",
      resultingFEN: FEN_AFTER_E4,
      sanMove: "e4",
      gameOver: null,
    },
  ],
};

const PROMO_LEGAL_MOVES: LegalMoves = {
  e7: [
    {
      endSquare: "e8q",
      resultingFEN: PROMO_RESULT_FEN,
      sanMove: "e8=Q",
      gameOver: null,
    },
    {
      endSquare: "e8r",
      resultingFEN: "4k2R/8/8/8/8/8/8/4K3 b - - 0 1",
      sanMove: "e8=R",
      gameOver: null,
    },
  ],
};

interface PointerInit {
  button?: number;
  buttons?: number;
  clientX?: number;
  clientY?: number;
  pointerId?: number;
  pointerType?: string;
}

function createPointerEvent(type: string, init: PointerInit = {}): Event {
  const {
    button = 0,
    buttons = button === 0 ? 1 : 0,
    clientX = 0,
    clientY = 0,
    pointerId = 1,
    pointerType = "mouse",
  } = init;

  if (typeof window.PointerEvent === "function") {
    return new window.PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      button,
      buttons,
      clientX,
      clientY,
      pointerId,
      pointerType,
    });
  }

  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button,
    buttons,
    clientX,
    clientY,
  });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  return event;
}

function clickSquare(squareEl: HTMLElement, init: PointerInit = {}) {
  fireEvent(squareEl, createPointerEvent("pointerdown", init));
  fireEvent(window, createPointerEvent("pointerup", init));
}

function getSquare(container: HTMLElement, square: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[data-square="${square}"]`);
  if (!el) {
    throw new Error(`Square ${square} not found`);
  }
  return el;
}

interface RenderPieceBoardOptions {
  fen?: string;
  boardOrientation?: PlayerColour;
  legalMoves?: LegalMoves;
  botThinking?: boolean;
  isViewingHistory?: boolean;
  termination?: LocalTermination | null;
  visualPromotionMove?: string | null;
}

function renderPieceBoard(options: RenderPieceBoardOptions = {}) {
  const {
    fen = startingPosition,
    boardOrientation = "White",
    legalMoves = DEFAULT_LEGAL_MOVES,
    botThinking = false,
    isViewingHistory = false,
    termination = null,
    visualPromotionMove = null,
  } = options;

  const commitPlayerMove = vi.fn();
  const requestBotMove = vi.fn();
  const setVisualPromotionMove = vi.fn();
  const setVisualFEN = vi.fn();

  const entry = {
    ply: 0,
    fen,
    uciMove: null,
    sanMove: null,
    gameOver: null,
    legalMoves,
  };

  const settingsValue: GameSettings = {
    gameId: 1,
    initialFen: fen,
    playerColour: "White",
    boardOrientation,
    botModel: "intermediate",
    timeline: [entry],
    viewPly: isViewingHistory ? 0 : null,
    termination,
    failedRequest: null,
    retryNonce: 0,
    apiError: null,
    backendHealth: INITIAL_BACKEND_HEALTH,
    currentGameState: {
      gameOver: null,
      uciMove: null,
      sanMove: null,
      fen,
      legalMoves,
    },
    displayedEntry: entry,
    isViewingHistory,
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

  const Harness: React.FC = () => {
    const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

    const visualsValue: VisualPosition = {
      visualFEN: fenStringToVisualFen(fen, boardOrientation),
      setVisualFEN,
      visualLegalMoves: legalMoves,
      selectedSquare,
      setSelectedSquare,
      visualPromotionMove,
      setVisualPromotionMove,
      requestBotMove,
      retryLastRequest: vi.fn(),
      botThinking,
      hintMove: null,
      hintSan: null,
      hintLoading: false,
      canRequestHint: true,
      toggleHint: vi.fn(),
      clearHint: vi.fn(),
      undoMove: vi.fn(),
      resignGame: vi.fn(),
    };

    return (
      <UiPreferencesProvider
        initialPreferences={{ animationsEnabled: false, soundEnabled: false }}
      >
        <GameSettingsContext.Provider value={settingsValue}>
          <GameVisualsContext.Provider value={visualsValue}>
            <div data-testid="selected-square">{selectedSquare ?? ""}</div>
            <div data-testid="outside-board">Outside</div>
            <PieceBoard />
          </GameVisualsContext.Provider>
        </GameSettingsContext.Provider>
      </UiPreferencesProvider>
    );
  };

  const view = render(<Harness />);
  return {
    ...view,
    commitPlayerMove,
    requestBotMove,
    setVisualPromotionMove,
    setVisualFEN,
  };
}

describe("PieceBoard", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("selects a moveable piece on click, marks legal targets, and executes click-to-move", () => {
    const { container, commitPlayerMove, requestBotMove } = renderPieceBoard();

    const e2 = getSquare(container, "e2");
    const e3 = getSquare(container, "e3");
    const e4 = getSquare(container, "e4");

    expect(e2).toHaveAttribute("data-moveable", "true");
    expect(e4).not.toHaveAttribute("data-legal-target");

    clickSquare(e2);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("e2");
    expect(e3).toHaveAttribute("data-legal-target", "true");
    expect(e4).toHaveAttribute("data-legal-target", "true");

    clickSquare(e4);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");
    expect(commitPlayerMove).toHaveBeenCalledWith({
      gameOver: null,
      uciMove: "e2e4",
      sanMove: "e4",
      fen: FEN_AFTER_E4,
    });
    expect(requestBotMove).toHaveBeenCalledWith(FEN_AFTER_E4);
  });

  it("omits requestBotMove when a clicked move delivers checkmate", () => {
    const mateLegalMoves: LegalMoves = {
      e2: [
        {
          endSquare: "e4",
          resultingFEN: FEN_AFTER_E4,
          sanMove: "e4#",
          gameOver: "White",
        },
      ],
    };

    const { container, commitPlayerMove, requestBotMove } = renderPieceBoard({
      legalMoves: mateLegalMoves,
    });

    clickSquare(getSquare(container, "e2"));
    clickSquare(getSquare(container, "e4"));

    expect(commitPlayerMove).toHaveBeenCalledWith({
      gameOver: "White",
      uciMove: "e2e4",
      sanMove: "e4#",
      fen: FEN_AFTER_E4,
    });
    expect(requestBotMove).not.toHaveBeenCalled();
  });

  it("cancels selection on re-click, illegal square, outside click, Escape, and right-click", () => {
    const { container, commitPlayerMove } = renderPieceBoard();
    const e2 = getSquare(container, "e2");
    const a5 = getSquare(container, "a5");

    // Re-click origin square toggles selection off
    clickSquare(e2);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("e2");
    clickSquare(e2);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");

    // Clicking an illegal square clears selection
    clickSquare(e2);
    clickSquare(a5);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");

    // Pointer-down outside board clears selection
    clickSquare(e2);
    fireEvent(
      screen.getByTestId("outside-board"),
      createPointerEvent("pointerdown", { button: 0 }),
    );
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");

    // Escape key clears selection
    clickSquare(e2);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");

    // Right-click cancels selection
    clickSquare(e2);
    fireEvent(e2, createPointerEvent("pointerdown", { button: 2, buttons: 2 }));
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");

    expect(commitPlayerMove).not.toHaveBeenCalled();
  });

  it("opens promotion flow instead of committing directly on pawn promotion click", () => {
    const {
      container,
      commitPlayerMove,
      requestBotMove,
      setVisualPromotionMove,
    } = renderPieceBoard({
      fen: PROMO_FEN,
      legalMoves: PROMO_LEGAL_MOVES,
    });

    clickSquare(getSquare(container, "e7"));
    clickSquare(getSquare(container, "e8"));

    expect(setVisualPromotionMove).toHaveBeenCalledWith("e7e8q");
    expect(commitPlayerMove).not.toHaveBeenCalled();
    expect(requestBotMove).not.toHaveBeenCalled();
  });

  it("executes a legal drag-and-drop move and snaps back on illegal or off-board drops", () => {
    const { container, commitPlayerMove, requestBotMove } = renderPieceBoard();

    const boardEl = container.querySelector<HTMLElement>(
      '[data-input-locked="false"]',
    );
    expect(boardEl).not.toBeNull();

    vi.spyOn(boardEl!, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 480,
      height: 480,
      right: 480,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const e2 = getSquare(container, "e2");

    // 1. Illegal drop (e2 -> a5 at col 0, row 3 => (30, 210)) snaps back cleanly
    fireEvent(
      e2,
      createPointerEvent("pointerdown", {
        button: 0,
        clientX: 270,
        clientY: 390,
        pointerId: 10,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 0,
        buttons: 1,
        clientX: 30,
        clientY: 210,
        pointerId: 10,
      }),
    );
    expect(
      document.querySelector('[data-drag-ghost="true"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-drag-target="true"]'),
    ).not.toBeInTheDocument();

    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 0,
        buttons: 0,
        clientX: 30,
        clientY: 210,
        pointerId: 10,
      }),
    );
    expect(
      document.querySelector('[data-drag-ghost="true"]'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");
    expect(commitPlayerMove).not.toHaveBeenCalled();

    // 2. Legal drop (e2 -> e4 at col 4, row 4 => (270, 270)) commits e2e4
    fireEvent(
      e2,
      createPointerEvent("pointerdown", {
        button: 0,
        clientX: 270,
        clientY: 390,
        pointerId: 11,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 0,
        buttons: 1,
        clientX: 270,
        clientY: 270,
        pointerId: 11,
      }),
    );
    expect(
      document.querySelector('[data-drag-ghost="true"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-drag-target="true"]'),
    ).toBeInTheDocument();

    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 0,
        buttons: 0,
        clientX: 270,
        clientY: 270,
        pointerId: 11,
      }),
    );

    expect(
      document.querySelector('[data-drag-ghost="true"]'),
    ).not.toBeInTheDocument();
    expect(commitPlayerMove).toHaveBeenCalledWith({
      gameOver: null,
      uciMove: "e2e4",
      sanMove: "e4",
      fen: FEN_AFTER_E4,
    });
    expect(requestBotMove).toHaveBeenCalledWith(FEN_AFTER_E4);
  });

  it("locks board input when bot is thinking, viewing history, terminated, or promoting", () => {
    const lockedCases: Array<{
      label: string;
      options: RenderPieceBoardOptions;
    }> = [
      { label: "botThinking", options: { botThinking: true } },
      { label: "isViewingHistory", options: { isViewingHistory: true } },
      {
        label: "termination",
        options: {
          termination: { kind: "resignation", winner: "Black" },
        },
      },
      {
        label: "visualPromotionMove",
        options: { visualPromotionMove: "e7e8q" },
      },
    ];

    for (const testCase of lockedCases) {
      const { container, commitPlayerMove } = renderPieceBoard(
        testCase.options,
      );

      expect(
        container.querySelector('[data-input-locked="true"]'),
      ).toBeInTheDocument();

      const e2 = getSquare(container, "e2");
      expect(e2).not.toHaveAttribute("data-moveable");

      clickSquare(e2);
      expect(screen.getByTestId("selected-square")).toHaveTextContent("");
      expect(commitPlayerMove).not.toHaveBeenCalled();

      cleanup();
    }
  });
});
