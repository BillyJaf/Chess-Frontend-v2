import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import styles from "./PieceBoard.module.css";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useUiPreferences } from "../../../context/UiPreferencesContext";
import type { PlayerColour } from "../../../types/types";
import {
  pieceImagePath,
  pieceLabel,
  ranksAndFiles,
} from "../../../utils/helpers";
import {
  computePieceGlides,
  findLegalMoveForTarget,
  getLegalDestinationSquares,
  pointToSquare,
  type BoardTransitionSnapshot,
  type PieceGlide,
  type SuppressedDragGlide,
} from "../../../utils/boardInteraction";
import type { DrawnArrow } from "./MoveArrowOverlay";

const DRAG_THRESHOLD_PX = 4;
const PIECE_SCALE = 0.86;
const DRAG_GHOST_SCALE = 1.12;
const DEFAULT_TILE_SIZE = 60;

export interface PieceBoardProps {
  onToggleMarkedSquare?: (square: string) => void;
  onToggleDrawnArrow?: (from: string, to: string) => void;
  onDraftArrowChange?: (arrow: DrawnArrow | null) => void;
  onClearAnnotations?: () => void;
}

interface DragSession {
  pointerId: number;
  origin: string;
  originIndex: number;
  piece: string;
  piecePath: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  tileSize: number;
  isDragging: boolean;
  wasAlreadySelected: boolean;
}

interface RightDragSession {
  pointerId: number;
  origin: string;
  startX: number;
  startY: number;
  hasMoved: boolean;
  currentTarget: string | null;
}

interface DragVisual {
  origin: string;
  piece: string;
  piecePath: string;
  tileSize: number;
  hoveredSquare: string | null;
}

interface ActiveGlide extends PieceGlide {
  animating: boolean;
}

type GlideCSSProperties = React.CSSProperties & {
  "--glide-x"?: string;
  "--glide-y"?: string;
};

function areAnimationsDisabled(): boolean {
  if (typeof window === "undefined") {
    return true;
  }
  if (document.documentElement.dataset.animations === "off") {
    return true;
  }
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function applyGhostTransform(
  el: HTMLImageElement,
  clientX: number,
  clientY: number,
): void {
  el.style.transform = `translate3d(${clientX}px, ${clientY}px, 0) translate(-50%, -50%) scale(${DRAG_GHOST_SCALE})`;
}

function resolveRightDragSquare(
  e: PointerEvent,
  boardEl: HTMLDivElement | null,
  boardOrientation: PlayerColour,
): string | null {
  if (!boardEl) {
    return null;
  }
  const rect = boardEl.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return pointToSquare(e.clientX, e.clientY, rect, boardOrientation);
  }
  if (e.target instanceof Element) {
    const squareEl = e.target.closest<HTMLElement>("[data-square]");
    if (squareEl && boardEl.contains(squareEl)) {
      return squareEl.dataset.square ?? null;
    }
  }
  return null;
}

const PieceBoard: React.FC<PieceBoardProps> = ({
  onToggleMarkedSquare,
  onToggleDrawnArrow,
  onDraftArrowChange,
  onClearAnnotations,
}) => {
  const {
    visualLegalMoves,
    visualFEN,
    setVisualFEN,
    selectedSquare,
    setSelectedSquare,
    visualPromotionMove,
    setVisualPromotionMove,
    requestBotMove,
    botThinking,
  } = useGameVisuals();
  const {
    gameId,
    boardOrientation,
    displayedEntry,
    isViewingHistory,
    termination,
    commitPlayerMove,
  } = useGameSettings();
  const { animationsEnabled, showLegalMoves } = useUiPreferences();

  const isInputLocked =
    botThinking ||
    termination !== null ||
    isViewingHistory ||
    visualPromotionMove !== null;

  const boardRef = useRef<HTMLDivElement | null>(null);
  const ghostRef = useRef<HTMLImageElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const cleanupWindowDragRef = useRef<(() => void) | null>(null);
  const rightDragSessionRef = useRef<RightDragSession | null>(null);
  const cleanupWindowRightDragRef = useRef<(() => void) | null>(null);
  const cleanupContextSuppressRef = useRef<(() => void) | null>(null);
  const suppressContextMenuRef = useRef<boolean>(false);
  const suppressedDragRef = useRef<SuppressedDragGlide | null>(null);

  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null);
  const [activeGlides, setActiveGlides] = useState<Record<string, ActiveGlide>>(
    {},
  );

  const ranksFiles = useMemo(
    () => ranksAndFiles(boardOrientation),
    [boardOrientation],
  );

  const legalDestinations = useMemo(
    () =>
      isInputLocked
        ? new Set<string>()
        : getLegalDestinationSquares(visualLegalMoves, selectedSquare),
    [isInputLocked, visualLegalMoves, selectedSquare],
  );

  const executeMove = useCallback(
    (
      origin: string,
      originIndex: number,
      targetSquare: string,
      targetIndex: number,
      viaDrag: boolean,
    ): boolean => {
      const resultingGameState = findLegalMoveForTarget(
        visualLegalMoves,
        origin,
        targetSquare,
      );
      if (!resultingGameState) {
        return false;
      }

      const { endSquare, resultingFEN, gameOver, sanMove } = resultingGameState;
      const isPawnPromotion = endSquare.length === 3;

      setSelectedSquare(null);

      if (viaDrag) {
        suppressedDragRef.current = {
          gameId,
          ply: displayedEntry.ply + 1,
          from: origin,
          to: targetSquare,
        };
      } else {
        suppressedDragRef.current = null;
      }

      if (isPawnPromotion) {
        if (viaDrag && targetIndex >= 0 && targetIndex < 64) {
          const movedPiece = visualFEN.charAt(originIndex);
          const chars = visualFEN.split("");
          chars[originIndex] = "X";
          chars[targetIndex] = movedPiece;
          setVisualFEN(chars.join(""));
        }
        setVisualPromotionMove(origin + endSquare);
        return true;
      }

      commitPlayerMove({
        gameOver,
        uciMove: origin + endSquare,
        sanMove,
        fen: resultingFEN,
      });

      if (!gameOver) {
        requestBotMove(resultingFEN);
      }

      return true;
    },
    [
      visualLegalMoves,
      setSelectedSquare,
      gameId,
      displayedEntry.ply,
      visualFEN,
      setVisualFEN,
      setVisualPromotionMove,
      commitPlayerMove,
      requestBotMove,
    ],
  );

  // Keep latest values accessible to synchronous window pointer listeners.
  const latestRef = useRef({
    boardOrientation,
    ranksFiles,
    visualLegalMoves,
    isInputLocked,
    executeMove,
    setSelectedSquare,
    onToggleMarkedSquare,
    onToggleDrawnArrow,
    onDraftArrowChange,
    onClearAnnotations,
  });

  useEffect(() => {
    latestRef.current = {
      boardOrientation,
      ranksFiles,
      visualLegalMoves,
      isInputLocked,
      executeMove,
      setSelectedSquare,
      onToggleMarkedSquare,
      onToggleDrawnArrow,
      onDraftArrowChange,
      onClearAnnotations,
    };
  }, [
    boardOrientation,
    ranksFiles,
    visualLegalMoves,
    isInputLocked,
    executeMove,
    setSelectedSquare,
    onToggleMarkedSquare,
    onToggleDrawnArrow,
    onDraftArrowChange,
    onClearAnnotations,
  ]);

  const suppressNextWindowContextMenu = useCallback((timeoutMs = 1000) => {
    cleanupContextSuppressRef.current?.();
    suppressContextMenuRef.current = true;

    const suppressOnce = (ctxEvent: MouseEvent) => {
      ctxEvent.preventDefault();
      suppressContextMenuRef.current = false;
      cleanupContextSuppressRef.current?.();
    };

    const timerId = window.setTimeout(() => {
      cleanupContextSuppressRef.current?.();
    }, timeoutMs);

    window.addEventListener("contextmenu", suppressOnce, {
      capture: true,
      once: true,
    });

    cleanupContextSuppressRef.current = () => {
      window.clearTimeout(timerId);
      window.removeEventListener("contextmenu", suppressOnce, {
        capture: true,
      });
      cleanupContextSuppressRef.current = null;
    };
  }, []);

  const cancelActiveDrag = useCallback((clearSelection: boolean) => {
    const session = dragSessionRef.current;
    if (session && boardRef.current) {
      try {
        if (boardRef.current.hasPointerCapture?.(session.pointerId)) {
          boardRef.current.releasePointerCapture(session.pointerId);
        }
      } catch {
        // Ignore synthetic/unregistered pointer capture release errors.
      }
    }

    cleanupWindowDragRef.current?.();
    cleanupWindowDragRef.current = null;
    dragSessionRef.current = null;
    setDragVisual(null);

    if (clearSelection) {
      latestRef.current.setSelectedSquare(null);
    }
  }, []);

  const cancelRightDrag = useCallback(() => {
    const session = rightDragSessionRef.current;
    if (session && boardRef.current) {
      try {
        if (boardRef.current.hasPointerCapture?.(session.pointerId)) {
          boardRef.current.releasePointerCapture(session.pointerId);
        }
      } catch {
        // Ignore synthetic/unregistered pointer capture release errors.
      }
    }

    cleanupWindowRightDragRef.current?.();
    cleanupWindowRightDragRef.current = null;
    rightDragSessionRef.current = null;
    latestRef.current.onDraftArrowChange?.(null);
  }, []);

  // Cancel active drag cleanly if input locks or board/game context changes.
  useEffect(() => {
    cancelActiveDrag(false);
  }, [
    isInputLocked,
    gameId,
    boardOrientation,
    displayedEntry.ply,
    cancelActiveDrag,
  ]);

  // Cancel active right-drag cleanly if board position, orientation, game, or promotion changes.
  useEffect(() => {
    cancelRightDrag();
  }, [
    gameId,
    boardOrientation,
    displayedEntry.ply,
    displayedEntry.fen,
    visualPromotionMove,
    cancelRightDrag,
  ]);

  // Clean up window listeners on unmount.
  useEffect(() => {
    return () => {
      cleanupWindowDragRef.current?.();
      cleanupWindowDragRef.current = null;
      dragSessionRef.current = null;
      cleanupWindowRightDragRef.current?.();
      cleanupWindowRightDragRef.current = null;
      rightDragSessionRef.current = null;
      cleanupContextSuppressRef.current?.();
    };
  }, []);

  // Keep grabbing cursor across the viewport while actively dragging.
  const isDragging = dragVisual !== null;
  useEffect(() => {
    if (!isDragging) {
      return;
    }
    const previousCursor = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = previousCursor;
    };
  }, [isDragging]);

  // Position drag ghost immediately on initial mount before browser paint.
  useLayoutEffect(() => {
    const ghost = ghostRef.current;
    const session = dragSessionRef.current;
    if (ghost && session && session.isDragging) {
      applyGhostTransform(ghost, session.currentX, session.currentY);
    }
  }, [dragVisual?.origin, dragVisual?.piece]);

  // Outside-board click cancels active selection cleanly.
  useEffect(() => {
    if (!selectedSquare) {
      return;
    }

    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (dragSessionRef.current !== null) {
        return;
      }
      const boardEl = boardRef.current;
      if (boardEl && e.target instanceof Node && boardEl.contains(e.target)) {
        return;
      }
      setSelectedSquare(null);
    };

    window.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      window.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [selectedSquare, setSelectedSquare]);

  // Pressing Escape cancels active selection or drag cleanly.
  useEffect(() => {
    if (!selectedSquare && !isDragging) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelActiveDrag(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedSquare, isDragging, cancelActiveDrag]);

  // Compute smooth piece glides on 1-ply forward/backward transitions
  // (skipped for the dragged piece immediately after a drag-drop).
  const prevSnapshotRef = useRef<BoardTransitionSnapshot>({
    gameId,
    boardOrientation,
    entry: displayedEntry,
  });

  useEffect(() => {
    if (!animationsEnabled) {
      setActiveGlides({});
    }
  }, [animationsEnabled]);

  useLayoutEffect(() => {
    const prev = prevSnapshotRef.current;
    const curr: BoardTransitionSnapshot = {
      gameId,
      boardOrientation,
      entry: displayedEntry,
    };
    prevSnapshotRef.current = curr;

    const positionChanged =
      prev.gameId !== curr.gameId ||
      prev.boardOrientation !== curr.boardOrientation ||
      prev.entry.ply !== curr.entry.ply;

    if (!positionChanged) {
      return;
    }

    const suppressed = suppressedDragRef.current;
    suppressedDragRef.current = null;

    if (!animationsEnabled || areAnimationsDisabled()) {
      setActiveGlides({});
      return;
    }

    const computed = computePieceGlides(prev, curr, suppressed);
    const nextGlides: Record<string, ActiveGlide> = {};
    for (const [sq, glide] of Object.entries(computed)) {
      nextGlides[sq] = { ...glide, animating: true };
    }
    setActiveGlides(nextGlides);
  }, [gameId, boardOrientation, displayedEntry, animationsEnabled]);

  const handleGlideAnimationEnd = useCallback(
    (square: string, glideKey: string) => {
      setActiveGlides((prev) => {
        const current = prev[square];
        if (!current || current.key !== glideKey || !current.animating) {
          return prev;
        }
        return {
          ...prev,
          [square]: {
            ...current,
            animating: false,
          },
        };
      });
    },
    [],
  );

  const startDragTracking = useCallback(
    (session: DragSession) => {
      cleanupWindowDragRef.current?.();
      dragSessionRef.current = session;

      const handlePointerMove = (e: PointerEvent) => {
        const active = dragSessionRef.current;
        if (!active || e.pointerId !== active.pointerId) {
          return;
        }

        // Right-clicking while holding left mouse button cancels the drag cleanly.
        if (e.pointerType === "mouse" && (e.buttons & 2) !== 0) {
          suppressNextWindowContextMenu(1000);
          cancelActiveDrag(true);
          return;
        }

        active.currentX = e.clientX;
        active.currentY = e.clientY;

        if (!active.isDragging) {
          const distance = Math.hypot(
            e.clientX - active.startX,
            e.clientY - active.startY,
          );
          if (distance <= DRAG_THRESHOLD_PX) {
            return;
          }
          active.isDragging = true;
        }

        if (ghostRef.current) {
          applyGhostTransform(ghostRef.current, e.clientX, e.clientY);
        }

        const boardEl = boardRef.current;
        let nextHovered: string | null = null;
        if (boardEl) {
          const rect = boardEl.getBoundingClientRect();
          if (rect.width > 0) {
            active.tileSize = rect.width / 8;
          }
          const overSquare = pointToSquare(
            e.clientX,
            e.clientY,
            rect,
            latestRef.current.boardOrientation,
          );
          if (
            overSquare &&
            findLegalMoveForTarget(
              latestRef.current.visualLegalMoves,
              active.origin,
              overSquare,
            )
          ) {
            nextHovered = overSquare;
          }
        }

        setDragVisual((prev) => {
          if (
            prev &&
            prev.origin === active.origin &&
            prev.hoveredSquare === nextHovered &&
            prev.tileSize === active.tileSize
          ) {
            return prev;
          }
          return {
            origin: active.origin,
            piece: active.piece,
            piecePath: active.piecePath,
            tileSize: active.tileSize,
            hoveredSquare: nextHovered,
          };
        });
      };

      const handlePointerUp = (e: PointerEvent) => {
        const active = dragSessionRef.current;
        if (!active || e.pointerId !== active.pointerId) {
          return;
        }

        const wasDragging = active.isDragging;
        const wasAlreadySelected = active.wasAlreadySelected;
        const origin = active.origin;
        const originIndex = active.originIndex;

        cancelActiveDrag(false);

        if (latestRef.current.isInputLocked) {
          return;
        }

        if (!wasDragging) {
          if (wasAlreadySelected) {
            latestRef.current.setSelectedSquare(null);
          }
          return;
        }

        const boardEl = boardRef.current;
        const dropSquare = boardEl
          ? pointToSquare(
              e.clientX,
              e.clientY,
              boardEl.getBoundingClientRect(),
              latestRef.current.boardOrientation,
            )
          : null;

        if (dropSquare && dropSquare !== origin) {
          const dropIndex = latestRef.current.ranksFiles.indexOf(dropSquare);
          const moved = latestRef.current.executeMove(
            origin,
            originIndex,
            dropSquare,
            dropIndex,
            true,
          );
          if (moved) {
            return;
          }
          // Dropped on an illegal square: snap back and clear selection.
          latestRef.current.setSelectedSquare(null);
          return;
        }

        if (dropSquare === origin) {
          // Released back on origin square: toggle off if already selected,
          // otherwise keep selected so slight click wobble still selects.
          if (wasAlreadySelected) {
            latestRef.current.setSelectedSquare(null);
          }
          return;
        }

        // Dropped outside the board: snap back cleanly and clear selection.
        latestRef.current.setSelectedSquare(null);
      };

      const handlePointerCancel = (e: PointerEvent) => {
        const active = dragSessionRef.current;
        if (!active || e.pointerId !== active.pointerId) {
          return;
        }
        cancelActiveDrag(true);
      };

      const handleWindowBlur = () => {
        cancelActiveDrag(true);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
      window.addEventListener("blur", handleWindowBlur);

      cleanupWindowDragRef.current = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerCancel);
        window.removeEventListener("blur", handleWindowBlur);
      };
    },
    [cancelActiveDrag, suppressNextWindowContextMenu],
  );

  const startRightDragTracking = useCallback(
    (session: RightDragSession) => {
      cleanupWindowRightDragRef.current?.();
      rightDragSessionRef.current = session;

      const handlePointerMove = (e: PointerEvent) => {
        const active = rightDragSessionRef.current;
        if (!active || e.pointerId !== active.pointerId) {
          return;
        }

        const boardEl = boardRef.current;
        const rect = boardEl?.getBoundingClientRect();
        const hasLayout = Boolean(rect && rect.width > 0 && rect.height > 0);

        if (!active.hasMoved) {
          const distance = Math.hypot(
            e.clientX - active.startX,
            e.clientY - active.startY,
          );
          if (hasLayout && distance <= DRAG_THRESHOLD_PX) {
            return;
          }
          active.hasMoved = true;
        }

        const nextTarget = resolveRightDragSquare(
          e,
          boardEl,
          latestRef.current.boardOrientation,
        );
        if (nextTarget !== active.currentTarget) {
          active.currentTarget = nextTarget;
          if (nextTarget && nextTarget !== active.origin) {
            latestRef.current.onDraftArrowChange?.({
              from: active.origin,
              to: nextTarget,
            });
          } else {
            latestRef.current.onDraftArrowChange?.(null);
          }
        }
      };

      const handlePointerUp = (e: PointerEvent) => {
        const active = rightDragSessionRef.current;
        if (!active || e.pointerId !== active.pointerId) {
          return;
        }

        // Ignore release of another mouse button while the right button is still held.
        if (e.button !== 2 && (e.buttons & 2) !== 0) {
          return;
        }

        const distance = Math.hypot(
          e.clientX - active.startX,
          e.clientY - active.startY,
        );
        const moved = active.hasMoved || distance > DRAG_THRESHOLD_PX;
        const boardEl = boardRef.current;
        const resolvedTarget = resolveRightDragSquare(
          e,
          boardEl,
          latestRef.current.boardOrientation,
        );

        let targetSquare: string | null;
        if (!moved) {
          const rect = boardEl?.getBoundingClientRect();
          if (rect && rect.width === 0 && rect.height === 0) {
            targetSquare = resolvedTarget ?? active.origin;
          } else {
            targetSquare = active.origin;
          }
        } else {
          targetSquare = resolvedTarget;
        }

        const origin = active.origin;
        cancelRightDrag();
        suppressContextMenuRef.current = true;
        if (targetSquare === null) {
          suppressNextWindowContextMenu(150);
          return;
        }

        if (targetSquare === origin) {
          latestRef.current.onToggleMarkedSquare?.(origin);
        } else {
          latestRef.current.onToggleDrawnArrow?.(origin, targetSquare);
        }
      };

      const handlePointerCancel = (e: PointerEvent) => {
        const active = rightDragSessionRef.current;
        if (!active || e.pointerId !== active.pointerId) {
          return;
        }
        cancelRightDrag();
      };

      const handleWindowBlur = () => {
        cancelRightDrag();
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerCancel);
      window.addEventListener("blur", handleWindowBlur);

      cleanupWindowRightDragRef.current = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerCancel);
        window.removeEventListener("blur", handleWindowBlur);
      };
    },
    [cancelRightDrag, suppressNextWindowContextMenu],
  );

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    squareIndex: number,
    square: string,
  ) => {
    // Right-click cancels active selection/drag first; otherwise marks squares or draws arrows.
    if (e.button === 2) {
      if (
        selectedSquare !== null ||
        dragSessionRef.current !== null ||
        (e.buttons & 1) !== 0
      ) {
        suppressContextMenuRef.current = true;
        cancelActiveDrag(true);
        return;
      }

      if (
        visualPromotionMove !== null ||
        rightDragSessionRef.current !== null
      ) {
        return;
      }

      e.preventDefault();
      suppressContextMenuRef.current = true;

      try {
        boardRef.current?.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic pointer capture failures.
      }

      startRightDragTracking({
        pointerId: e.pointerId,
        origin: square,
        startX: e.clientX,
        startY: e.clientY,
        hasMoved: false,
        currentTarget: square,
      });
      return;
    }

    if (e.button !== 0) {
      return;
    }

    suppressContextMenuRef.current = false;
    cancelRightDrag();
    onClearAnnotations?.();

    if (isInputLocked) {
      return;
    }

    // Ignore extra simultaneous contacts (e.g. multi-touch second finger).
    if (dragSessionRef.current !== null) {
      return;
    }

    // 1. Clicking a legal destination executes click-to-move immediately.
    if (selectedSquare !== null && legalDestinations.has(square)) {
      e.preventDefault();
      e.stopPropagation();
      const originIndex = ranksFiles.indexOf(selectedSquare);
      executeMove(selectedSquare, originIndex, square, squareIndex, false);
      return;
    }

    // 2. Pressing a moveable friendly piece selects immediately (or prepares
    //    deselect-on-release if already selected) and begins drag tracking.
    const isMoveable = (visualLegalMoves[square]?.length ?? 0) > 0;
    if (isMoveable) {
      const piece = visualFEN.charAt(squareIndex);
      const piecePath = pieceImagePath(piece);
      if (!piecePath) {
        return;
      }

      e.preventDefault();

      // Clear any in-progress CSS glide so dragging never fights a transform.
      setActiveGlides((prev) => {
        if (!Object.values(prev).some((g) => g.animating)) {
          return prev;
        }
        const next: Record<string, ActiveGlide> = {};
        for (const [sq, g] of Object.entries(prev)) {
          next[sq] = { ...g, animating: false };
        }
        return next;
      });

      const wasAlreadySelected = selectedSquare === square;
      if (!wasAlreadySelected) {
        setSelectedSquare(square);
      }

      const boardRect = boardRef.current?.getBoundingClientRect();
      const tileSize =
        boardRect && boardRect.width > 0
          ? boardRect.width / 8
          : DEFAULT_TILE_SIZE;

      try {
        boardRef.current?.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic pointer capture failures.
      }

      startDragTracking({
        pointerId: e.pointerId,
        origin: square,
        originIndex: squareIndex,
        piece,
        piecePath,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        tileSize,
        isDragging: false,
        wasAlreadySelected,
      });
      return;
    }

    // 3. Clicking an illegal or empty non-target square cancels selection.
    if (selectedSquare !== null) {
      setSelectedSquare(null);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (selectedSquare !== null || dragSessionRef.current !== null) {
      e.preventDefault();
      suppressContextMenuRef.current = false;
      cancelActiveDrag(true);
      return;
    }

    if (
      suppressContextMenuRef.current ||
      rightDragSessionRef.current !== null ||
      visualPromotionMove === null
    ) {
      e.preventDefault();
      suppressContextMenuRef.current = false;
    }
  };

  const squares = visualFEN.split("").map((piece, i) => {
    const square = ranksFiles[i];
    const imagePath = pieceImagePath(piece);
    const isMoveable =
      !isInputLocked && (visualLegalMoves[square]?.length ?? 0) > 0;
    const isLegalDest = !isInputLocked && legalDestinations.has(square);
    const isDraggingOrigin = isDragging && dragVisual.origin === square;
    const isDragTarget =
      showLegalMoves && isDragging && dragVisual.hoveredSquare === square;
    const glide = activeGlides[square];
    const isGliding = Boolean(glide?.animating);

    const squareClasses = [styles.square];
    if (isGliding) {
      squareClasses.push(styles.squareGliding);
    }
    if (!isInputLocked && !isDragging) {
      if (isLegalDest && showLegalMoves) {
        squareClasses.push(styles.legalDestination);
      } else if (isMoveable) {
        squareClasses.push(styles.moveable);
      }
    }

    const glideStyle: GlideCSSProperties | undefined =
      isGliding && glide
        ? {
            "--glide-x": `${glide.dxSquares * 100}%`,
            "--glide-y": `${glide.dySquares * 100}%`,
          }
        : undefined;

    const isInteractiveSquare = isMoveable || isLegalDest;
    let squareAriaLabel: string | undefined;
    if (isLegalDest) {
      squareAriaLabel = imagePath
        ? `Capture ${pieceLabel(piece)} on ${square}`
        : `Move to ${square}`;
    } else if (isMoveable && imagePath) {
      squareAriaLabel = `${pieceLabel(piece)} on ${square}`;
    }

    return (
      <div
        key={square}
        className={squareClasses.join(" ")}
        role={isInteractiveSquare ? "button" : undefined}
        aria-label={squareAriaLabel}
        aria-pressed={
          isMoveable && selectedSquare === square ? "true" : undefined
        }
        data-square={square}
        data-moveable={isMoveable ? "true" : undefined}
        data-legal-target={isLegalDest ? "true" : undefined}
        data-dragging-origin={isDraggingOrigin ? "true" : undefined}
        data-gliding={isGliding ? "true" : undefined}
        onPointerDown={(e) => handleSquarePointerDown(e, i, square)}
      >
        {isDragTarget && (
          <div className={styles.dragTargetRing} data-drag-target="true" />
        )}
        {imagePath && (
          <div
            key={glide ? glide.key : "static"}
            className={`${styles.pieceMover} ${isGliding ? styles.pieceGlide : ""}`}
            style={glideStyle}
            onAnimationEnd={
              isGliding && glide
                ? () => handleGlideAnimationEnd(square, glide.key)
                : undefined
            }
          >
            <img
              className={`${styles.piece} ${
                isDraggingOrigin ? styles.pieceDraggingOrigin : ""
              }`}
              src={imagePath}
              alt={pieceLabel(piece)}
              draggable={false}
            />
          </div>
        )}
      </div>
    );
  });

  const boardClasses = [styles.pieceBoard];
  if (isInputLocked) {
    boardClasses.push(styles.lockedBoard);
  } else if (isDragging) {
    boardClasses.push(styles.draggingBoard);
  }

  const ghostSize = dragVisual ? dragVisual.tileSize * PIECE_SCALE : 0;

  return (
    <>
      <div
        ref={boardRef}
        className={boardClasses.join(" ")}
        data-input-locked={isInputLocked ? "true" : "false"}
        onContextMenu={handleContextMenu}
      >
        {squares}
      </div>
      {dragVisual &&
        typeof document !== "undefined" &&
        createPortal(
          <img
            ref={ghostRef}
            src={dragVisual.piecePath}
            alt={pieceLabel(dragVisual.piece)}
            draggable={false}
            className={styles.dragGhost}
            data-drag-ghost="true"
            style={{
              width: `${ghostSize}px`,
              height: `${ghostSize}px`,
            }}
          />,
          document.body,
        )}
    </>
  );
};

export default PieceBoard;
