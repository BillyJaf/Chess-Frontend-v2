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
import { squareToGridCoords } from "../../../utils/boardInteraction";
import { startingPosition } from "../../../utils/constants";
import { fenStringToVisualFen } from "../../../utils/helpers";
import Board from "./Board";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_AFTER_E4_E5 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";

const DEFAULT_LEGAL_MOVES: LegalMoves = {
  e2: [
    {
      endSquare: "e4",
      resultingFEN: FEN_AFTER_E4,
      sanMove: "e4",
      gameOver: null,
    },
  ],
};

const BOARD_SIZE = 480;
const TILE_SIZE = BOARD_SIZE / 8;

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
    buttons = button === 0 ? 1 : button === 2 ? 2 : 0,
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

function squareCenter(
  square: string,
  orientation: PlayerColour = "White",
): { clientX: number; clientY: number } {
  const coords = squareToGridCoords(square, orientation);
  if (!coords) {
    throw new Error(`Invalid square: ${square}`);
  }
  return {
    clientX: coords.col * TILE_SIZE + TILE_SIZE / 2,
    clientY: coords.row * TILE_SIZE + TILE_SIZE / 2,
  };
}

function getSquare(container: HTMLElement, square: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[data-square="${square}"]`);
  if (!el) {
    throw new Error(`Square ${square} not found`);
  }
  return el;
}

function mockPieceBoardRect(container: HTMLElement) {
  const pieceBoardEl = container.querySelector<HTMLElement>(
    "[data-input-locked]",
  );
  if (!pieceBoardEl) {
    throw new Error("PieceBoard root not found");
  }
  vi.spyOn(pieceBoardEl, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    right: BOARD_SIZE,
    bottom: BOARD_SIZE,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  return pieceBoardEl;
}

function rightClickSquare(
  container: HTMLElement,
  square: string,
  orientation: PlayerColour = "White",
  pointerId = 20,
) {
  const el = getSquare(container, square);
  const { clientX, clientY } = squareCenter(square, orientation);
  fireEvent(
    el,
    createPointerEvent("pointerdown", {
      button: 2,
      buttons: 2,
      clientX,
      clientY,
      pointerId,
    }),
  );
  fireEvent(
    window,
    createPointerEvent("pointerup", {
      button: 2,
      buttons: 0,
      clientX,
      clientY,
      pointerId,
    }),
  );
}

function rightDragBetween(
  container: HTMLElement,
  from: string,
  to: string,
  orientation: PlayerColour = "White",
  pointerId = 30,
) {
  const fromEl = getSquare(container, from);
  const start = squareCenter(from, orientation);
  const end = squareCenter(to, orientation);

  fireEvent(
    fromEl,
    createPointerEvent("pointerdown", {
      button: 2,
      buttons: 2,
      clientX: start.clientX,
      clientY: start.clientY,
      pointerId,
    }),
  );
  fireEvent(
    window,
    createPointerEvent("pointermove", {
      button: 2,
      buttons: 2,
      clientX: end.clientX,
      clientY: end.clientY,
      pointerId,
    }),
  );
  fireEvent(
    window,
    createPointerEvent("pointerup", {
      button: 2,
      buttons: 0,
      clientX: end.clientX,
      clientY: end.clientY,
      pointerId,
    }),
  );
}

function leftClickSquare(
  container: HTMLElement,
  square: string,
  orientation: PlayerColour = "White",
  pointerId = 1,
) {
  const el = getSquare(container, square);
  const { clientX, clientY } = squareCenter(square, orientation);
  fireEvent(
    el,
    createPointerEvent("pointerdown", {
      button: 0,
      buttons: 1,
      clientX,
      clientY,
      pointerId,
    }),
  );
  fireEvent(
    window,
    createPointerEvent("pointerup", {
      button: 0,
      buttons: 0,
      clientX,
      clientY,
      pointerId,
    }),
  );
}

interface BoardHarnessProps {
  gameId?: number;
  ply?: number;
  fen?: string;
  boardOrientation?: PlayerColour;
  legalMoves?: LegalMoves;
  botThinking?: boolean;
  isViewingHistory?: boolean;
  termination?: LocalTermination | null;
  visualPromotionMove?: string | null;
  hintMove?: string | null;
}

const BoardHarness: React.FC<BoardHarnessProps> = ({
  gameId = 1,
  ply = 0,
  fen = startingPosition,
  boardOrientation = "White",
  legalMoves = DEFAULT_LEGAL_MOVES,
  botThinking = false,
  isViewingHistory = false,
  termination = null,
  visualPromotionMove = null,
  hintMove = null,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

  const entry = {
    ply,
    fen,
    uciMove: null,
    sanMove: null,
    gameOver: null,
    legalMoves,
  };

  const settingsValue: GameSettings = {
    gameId,
    initialFen: startingPosition,
    playerColour: "White",
    boardOrientation,
    botModel: "intermediate",
    timeline: [entry],
    viewPly: isViewingHistory ? ply : null,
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
    commitPlayerMove: vi.fn(),
    commitBotMove: vi.fn(),
    attachLegalMoves: vi.fn(),
    setBotModel: vi.fn(),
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
    visualFEN: fenStringToVisualFen(fen, boardOrientation),
    setVisualFEN: vi.fn(),
    visualLegalMoves: legalMoves,
    selectedSquare,
    setSelectedSquare,
    visualPromotionMove,
    setVisualPromotionMove: vi.fn(),
    requestBotMove: vi.fn(),
    retryLastRequest: vi.fn(),
    botThinking,
    hintMove,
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
          <Board />
        </GameVisualsContext.Provider>
      </GameSettingsContext.Provider>
    </UiPreferencesProvider>
  );
};

describe("Board ephemeral right-click analysis marks", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("toggles square highlight overlays on right-click and prevents native context menu", () => {
    const { container } = render(<BoardHarness />);
    const pieceBoardEl = mockPieceBoardRect(container);

    rightClickSquare(container, "e4");
    expect(
      container.querySelector('[data-marked-square="e4"]'),
    ).toBeInTheDocument();

    rightClickSquare(container, "d5");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(2);

    // Second right-click on e4 toggles it off without affecting d5
    rightClickSquare(container, "e4");
    expect(
      container.querySelector('[data-marked-square="e4"]'),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector('[data-marked-square="d5"]'),
    ).toBeInTheDocument();

    // Native context menu is suppressed over the board
    const ctxEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    pieceBoardEl.dispatchEvent(ctxEvent);
    expect(ctxEvent.defaultPrevented).toBe(true);
  });

  it("draws, previews, and toggles planning arrows on right-drag and ignores off-board releases", () => {
    const { container } = render(<BoardHarness />);
    mockPieceBoardRect(container);

    const e2El = getSquare(container, "e2");
    const e2Pos = squareCenter("e2");
    const e4Pos = squareCenter("e4");

    // Start right-drag e2 -> e4 and verify live draft arrow preview before release
    fireEvent(
      e2El,
      createPointerEvent("pointerdown", {
        button: 2,
        buttons: 2,
        clientX: e2Pos.clientX,
        clientY: e2Pos.clientY,
        pointerId: 31,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 2,
        buttons: 2,
        clientX: e4Pos.clientX,
        clientY: e4Pos.clientY,
        pointerId: 31,
      }),
    );

    expect(
      container.querySelector(
        '[data-draft-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      ),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);

    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 2,
        buttons: 0,
        clientX: e4Pos.clientX,
        clientY: e4Pos.clientY,
        pointerId: 31,
      }),
    );

    expect(
      container.querySelector("[data-draft-arrow]"),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      ),
    ).toBeInTheDocument();

    // Add a second arrow g1 -> f3
    rightDragBetween(container, "g1", "f3", "White", 32);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(2);

    // Right-dragging an existing arrow (e2 -> e4) dims it on hover and toggles it off on release
    fireEvent(
      e2El,
      createPointerEvent("pointerdown", {
        button: 2,
        buttons: 2,
        clientX: e2Pos.clientX,
        clientY: e2Pos.clientY,
        pointerId: 33,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 2,
        buttons: 2,
        clientX: e4Pos.clientX,
        clientY: e4Pos.clientY,
        pointerId: 33,
      }),
    );
    expect(
      container.querySelector("[data-draft-arrow]"),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      ),
    ).toHaveAttribute("opacity", "0.45");

    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 2,
        buttons: 0,
        clientX: e4Pos.clientX,
        clientY: e4Pos.clientY,
        pointerId: 33,
      }),
    );
    expect(
      container.querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      ),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="g1"][data-arrow-to="f3"]',
      ),
    ).toBeInTheDocument();

    // Dragging away and returning to origin toggles the origin square mark instead of an arrow
    const c2El = getSquare(container, "c2");
    const c2Pos = squareCenter("c2");
    const c4Pos = squareCenter("c4");
    fireEvent(
      c2El,
      createPointerEvent("pointerdown", {
        button: 2,
        buttons: 2,
        clientX: c2Pos.clientX,
        clientY: c2Pos.clientY,
        pointerId: 34,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 2,
        buttons: 2,
        clientX: c4Pos.clientX,
        clientY: c4Pos.clientY,
        pointerId: 34,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 2,
        buttons: 2,
        clientX: c2Pos.clientX,
        clientY: c2Pos.clientY,
        pointerId: 34,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 2,
        buttons: 0,
        clientX: c2Pos.clientX,
        clientY: c2Pos.clientY,
        pointerId: 34,
      }),
    );
    expect(
      container.querySelector('[data-marked-square="c2"]'),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(1);

    // Releasing a right-drag outside the board cancels cleanly without adding marks or arrows
    const a2El = getSquare(container, "a2");
    const a2Pos = squareCenter("a2");
    fireEvent(
      a2El,
      createPointerEvent("pointerdown", {
        button: 2,
        buttons: 2,
        clientX: a2Pos.clientX,
        clientY: a2Pos.clientY,
        pointerId: 35,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 2,
        buttons: 2,
        clientX: -20,
        clientY: 200,
        pointerId: 35,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 2,
        buttons: 0,
        clientX: -20,
        clientY: 200,
        pointerId: 35,
      }),
    );
    expect(
      container.querySelector('[data-marked-square="a2"]'),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(1);
  });

  it("preserves right-click cancel priority when a piece is selected or being dragged", () => {
    const { container } = render(<BoardHarness />);
    mockPieceBoardRect(container);

    // 1. Right-click while a piece is selected cancels selection without marking or drawing
    leftClickSquare(container, "e2");
    expect(screen.getByTestId("selected-square")).toHaveTextContent("e2");

    rightDragBetween(container, "e4", "d5", "White", 40);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);

    // 2. Right-clicking while left-dragging cancels the drag without marking or drawing
    const e2El = getSquare(container, "e2");
    const e2Pos = squareCenter("e2");
    const e3Pos = squareCenter("e3");
    fireEvent(
      e2El,
      createPointerEvent("pointerdown", {
        button: 0,
        buttons: 1,
        clientX: e2Pos.clientX,
        clientY: e2Pos.clientY,
        pointerId: 41,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 0,
        buttons: 1,
        clientX: e3Pos.clientX,
        clientY: e3Pos.clientY,
        pointerId: 41,
      }),
    );
    expect(
      document.querySelector('[data-drag-ghost="true"]'),
    ).toBeInTheDocument();

    // Right button pressed while left button is still held
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 0,
        buttons: 3,
        clientX: e3Pos.clientX,
        clientY: e3Pos.clientY,
        pointerId: 41,
      }),
    );
    fireEvent(
      getSquare(container, "e3"),
      createPointerEvent("pointerdown", {
        button: 2,
        buttons: 3,
        clientX: e3Pos.clientX,
        clientY: e3Pos.clientY,
        pointerId: 41,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointerup", {
        button: 2,
        buttons: 1,
        clientX: e3Pos.clientX,
        clientY: e3Pos.clientY,
        pointerId: 41,
      }),
    );

    expect(
      document.querySelector('[data-drag-ghost="true"]'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);

    // 3. Subsequent right-click with nothing selected works normally
    rightClickSquare(container, "e4");
    expect(
      container.querySelector('[data-marked-square="e4"]'),
    ).toBeInTheDocument();
  });

  it("maps marks and arrows accurately in both White and Black orientations and preserves them on flip", () => {
    const { container, rerender } = render(
      <BoardHarness boardOrientation="White" />,
    );
    mockPieceBoardRect(container);

    rightClickSquare(container, "d4", "White");
    rightDragBetween(container, "e2", "e4", "White");

    const whiteArrowPath = container
      .querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      )
      ?.getAttribute("d");
    expect(whiteArrowPath).toBeTruthy();

    // Flipping orientation preserves marks/arrows and re-orients SVG path geometry
    rerender(<BoardHarness boardOrientation="Black" />);
    mockPieceBoardRect(container);

    expect(
      container.querySelector('[data-marked-square="d4"]'),
    ).toBeInTheDocument();
    const blackArrowPath = container
      .querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      )
      ?.getAttribute("d");
    expect(blackArrowPath).toBeTruthy();
    expect(blackArrowPath).not.toEqual(whiteArrowPath);

    // Drawing new marks and arrows directly in Black orientation resolves squares accurately
    rightClickSquare(container, "f6", "Black", 50);
    rightDragBetween(container, "e7", "e5", "Black", 51);
    expect(
      container.querySelector('[data-marked-square="f6"]'),
    ).toBeInTheDocument();
    expect(
      container.querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e7"][data-arrow-to="e5"]',
      ),
    ).toBeInTheDocument();
  });

  it("clears all marks and arrows on left-click, move, replay step, and new game", () => {
    const { container, rerender } = render(<BoardHarness />);
    mockPieceBoardRect(container);

    // 1. Left-click clears all marks and arrows
    rightClickSquare(container, "e4");
    rightDragBetween(container, "g1", "f3");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(1);

    leftClickSquare(container, "a5");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);

    // 2. Move / bot reply (ply + fen change) clears marks drawn while bot is thinking
    rerender(<BoardHarness botThinking={true} />);
    mockPieceBoardRect(container);

    rightClickSquare(container, "d5");
    rightDragBetween(container, "b1", "c3");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(1);

    rerender(<BoardHarness botThinking={false} ply={1} fen={FEN_AFTER_E4} />);
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);

    // 3. Replay step clears marks drawn while inspecting history
    rerender(
      <BoardHarness isViewingHistory={true} ply={1} fen={FEN_AFTER_E4} />,
    );
    mockPieceBoardRect(container);

    rightClickSquare(container, "c4");
    rightDragBetween(container, "f1", "c4");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(1);

    rerender(
      <BoardHarness isViewingHistory={true} ply={2} fen={FEN_AFTER_E4_E5} />,
    );
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);

    // 4. Starting a new game (gameId change even at same ply/FEN) clears marks
    rerender(<BoardHarness gameId={1} ply={0} fen={startingPosition} />);
    mockPieceBoardRect(container);

    rightClickSquare(container, "e4");
    rightDragBetween(container, "e2", "e4");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(1);

    rerender(<BoardHarness gameId={2} ply={0} fen={startingPosition} />);
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);
  });

  it("coexists with hint arrows and suppresses analysis marks during pawn promotion", () => {
    const { container, rerender } = render(<BoardHarness hintMove="g1f3" />);
    mockPieceBoardRect(container);

    rightDragBetween(container, "e2", "e4");
    const svg = container.querySelector('[data-hint-arrow="true"]');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("data-hint-from", "g1");
    expect(svg).toHaveAttribute("data-hint-to", "f3");
    expect(
      container.querySelector(
        '[data-drawn-arrow="true"][data-arrow-from="e2"][data-arrow-to="e4"]',
      ),
    ).toBeInTheDocument();

    // Left-click clears marks even while input is locked (e.g., viewing history)
    rerender(<BoardHarness isViewingHistory={true} />);
    mockPieceBoardRect(container);
    rightClickSquare(container, "e4");
    expect(
      container.querySelector('[data-marked-square="e4"]'),
    ).toBeInTheDocument();
    leftClickSquare(container, "e2");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
    expect(screen.getByTestId("selected-square")).toHaveTextContent("");

    // Promotion popover open suppresses new right-click marks
    rerender(<BoardHarness visualPromotionMove="e7e8q" />);
    mockPieceBoardRect(container);
    rightClickSquare(container, "d4");
    expect(container.querySelectorAll("[data-marked-square]")).toHaveLength(0);
  });

  it("cancels an active right-drag cleanly on window blur", () => {
    const { container } = render(<BoardHarness />);
    mockPieceBoardRect(container);

    const e2El = getSquare(container, "e2");
    const e2Pos = squareCenter("e2");
    const e4Pos = squareCenter("e4");

    fireEvent(
      e2El,
      createPointerEvent("pointerdown", {
        button: 2,
        buttons: 2,
        clientX: e2Pos.clientX,
        clientY: e2Pos.clientY,
        pointerId: 60,
      }),
    );
    fireEvent(
      window,
      createPointerEvent("pointermove", {
        button: 2,
        buttons: 2,
        clientX: e4Pos.clientX,
        clientY: e4Pos.clientY,
        pointerId: 60,
      }),
    );
    expect(container.querySelector("[data-draft-arrow]")).toBeInTheDocument();

    fireEvent(window, new Event("blur"));
    expect(
      container.querySelector("[data-draft-arrow]"),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("[data-drawn-arrow]")).toHaveLength(0);
  });

  it("keeps PromotionPopover open when triggering pawn promotion via click-to-move", () => {
    const promoFen = "6k1/4Pppp/b7/8/8/8/5PPP/6K1 w - - 0 1";
    const promoMoves: LegalMoves = {
      e7: [
        {
          endSquare: "e8q",
          resultingFEN: "4Q1k1/5ppp/b7/8/8/8/5PPP/6K1 b - - 0 1",
          sanMove: "e8=Q#",
          gameOver: "White",
        },
        {
          endSquare: "e8r",
          resultingFEN: "4R1k1/5ppp/b7/8/8/8/5PPP/6K1 b - - 0 1",
          sanMove: "e8=R#",
          gameOver: "White",
        },
      ],
    };

    const ClickPromoteHarness: React.FC = () => {
      const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
      const [visualPromotionMove, setVisualPromotionMove] = useState<
        string | null
      >(null);
      const [visualFEN, setVisualFEN] = useState(() =>
        fenStringToVisualFen(promoFen, "White"),
      );

      const entry = {
        ply: 0,
        fen: promoFen,
        uciMove: null,
        sanMove: null,
        gameOver: null,
        legalMoves: promoMoves,
      };

      const settingsValue: GameSettings = {
        gameId: 1,
        initialFen: promoFen,
        playerColour: "White",
        boardOrientation: "White",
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
          fen: promoFen,
          legalMoves: promoMoves,
        },
        displayedEntry: entry,
        isViewingHistory: false,
        gameHistory: [],
        undoTargetPly: null,
        canUndo: false,
        startNewGame: vi.fn(),
        commitPlayerMove: vi.fn(),
        commitBotMove: vi.fn(),
        attachLegalMoves: vi.fn(),
        setBotModel: vi.fn(),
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
        visualFEN,
        setVisualFEN,
        visualLegalMoves: promoMoves,
        selectedSquare,
        setSelectedSquare,
        visualPromotionMove,
        setVisualPromotionMove,
        requestBotMove: vi.fn(),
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

      return (
        <UiPreferencesProvider
          initialPreferences={{ animationsEnabled: false, soundEnabled: false }}
        >
          <GameSettingsContext.Provider value={settingsValue}>
            <GameVisualsContext.Provider value={visualsValue}>
              <Board />
            </GameVisualsContext.Provider>
          </GameSettingsContext.Provider>
        </UiPreferencesProvider>
      );
    };

    const { container } = render(<ClickPromoteHarness />);
    mockPieceBoardRect(container);

    // Click e7 pawn, then click e8 destination square: popover must stay open
    // and not self-cancel from the same bubbling pointerdown event.
    leftClickSquare(container, "e7");
    leftClickSquare(container, "e8");

    expect(
      screen.getByRole("dialog", { name: "Choose promotion piece for e8" }),
    ).toBeInTheDocument();
  });
});
