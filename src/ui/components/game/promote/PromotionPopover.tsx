import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import {
  computePromotionAnchor,
  type PromotionPieceKey,
} from "../../../utils/boardInteraction";
import {
  fenStringToVisualFen,
  pieceImagePath,
  pieceLabel,
} from "../../../utils/helpers";
import styles from "./PromotionPopover.module.css";

const SHORTCUT_TO_PIECE: Record<string, PromotionPieceKey> = {
  q: "q",
  r: "r",
  b: "b",
  n: "n",
};

const PromotionPopover: React.FC = () => {
  const { playerColour, boardOrientation, displayedEntry, commitPlayerMove } =
    useGameSettings();
  const {
    visualPromotionMove,
    visualLegalMoves,
    setVisualPromotionMove,
    setVisualFEN,
    requestBotMove,
  } = useGameVisuals();

  const columnRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const anchor = useMemo(
    () =>
      computePromotionAnchor(
        visualPromotionMove,
        boardOrientation,
        playerColour,
      ),
    [visualPromotionMove, boardOrientation, playerColour],
  );

  const handleCancel = useCallback(() => {
    setVisualPromotionMove(null);
    setVisualFEN(fenStringToVisualFen(displayedEntry.fen, boardOrientation));
  }, [
    setVisualPromotionMove,
    setVisualFEN,
    displayedEntry.fen,
    boardOrientation,
  ]);

  const handlePromote = useCallback(
    (pieceKey: PromotionPieceKey) => {
      if (!anchor) {
        return;
      }

      const { startSquare, targetSquare } = anchor;
      const chosenMove = (visualLegalMoves[startSquare] ?? []).find(
        ({ endSquare }) =>
          endSquare.slice(0, 2) === targetSquare &&
          endSquare[2]?.toLowerCase() === pieceKey,
      );

      setVisualPromotionMove(null);

      if (!chosenMove) {
        setVisualFEN(
          fenStringToVisualFen(displayedEntry.fen, boardOrientation),
        );
        return;
      }

      commitPlayerMove({
        gameOver: chosenMove.gameOver,
        uciMove: startSquare + chosenMove.endSquare,
        sanMove: chosenMove.sanMove,
        fen: chosenMove.resultingFEN,
      });

      if (!chosenMove.gameOver) {
        requestBotMove(chosenMove.resultingFEN);
      }
    },
    [
      anchor,
      visualLegalMoves,
      setVisualPromotionMove,
      setVisualFEN,
      displayedEntry.fen,
      boardOrientation,
      commitPlayerMove,
      requestBotMove,
    ],
  );

  // Focus Queen (the primary choice) when the popover opens.
  useEffect(() => {
    if (!anchor) {
      return;
    }
    buttonRefs.current[0]?.focus({ preventScroll: true });
  }, [anchor]);

  // Keyboard shortcuts: Q/R/B/N to promote, Escape to cancel, Arrow keys to navigate.
  useEffect(() => {
    if (!anchor) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        handleCancel();
        return;
      }

      const pieceKey = SHORTCUT_TO_PIECE[event.key.toLowerCase()];
      if (pieceKey) {
        event.preventDefault();
        event.stopPropagation();
        handlePromote(pieceKey);
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const activeIndex = buttonRefs.current.findIndex(
          (el) => el === document.activeElement,
        );
        const visualStep = event.key === "ArrowDown" ? 1 : -1;
        const delta = anchor.direction === "down" ? visualStep : -visualStep;
        const current = activeIndex === -1 ? 0 : activeIndex;
        const nextIndex = (current + delta + 4) % 4;
        buttonRefs.current[nextIndex]?.focus({ preventScroll: true });
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [anchor, handleCancel, handlePromote]);

  // Click anywhere outside the promotion column (including outside the board) cancels.
  useEffect(() => {
    if (!anchor) {
      return;
    }

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const columnEl = columnRef.current;
      if (
        columnEl &&
        event.target instanceof Node &&
        columnEl.contains(event.target)
      ) {
        return;
      }
      handleCancel();
    };

    window.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      window.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [anchor, handleCancel]);

  if (!anchor) {
    return null;
  }

  const isWhite = anchor.colour === "White";
  const isDown = anchor.direction === "down";

  const columnStyle: React.CSSProperties = {
    left: `${anchor.col * 12.5}%`,
    ...(isDown
      ? { top: `${anchor.row * 12.5}%` }
      : { bottom: `${(7 - anchor.row) * 12.5}%` }),
  };

  return (
    <>
      <div
        className={styles.scrim}
        data-promotion-scrim="true"
        aria-hidden="true"
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          handleCancel();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          handleCancel();
        }}
      />

      <div
        ref={columnRef}
        role="dialog"
        aria-label={`Choose promotion piece for ${anchor.targetSquare}`}
        className={`${styles.column} ${
          isDown ? styles.directionDown : styles.directionUp
        }`}
        style={columnStyle}
        data-promotion-popover="true"
        data-promotion-square={anchor.targetSquare}
        data-promotion-direction={anchor.direction}
        onPointerDown={(event) => {
          event.stopPropagation();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          handleCancel();
        }}
      >
        {anchor.options.map((option, index) => {
          const imagePath = pieceImagePath(option.piece);
          return (
            <button
              key={option.key}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              className={styles.optionButton}
              onClick={() => handlePromote(option.key)}
              aria-label={`Promote to ${pieceLabel(option.piece)} (${option.shortcut})`}
              title={`${option.name} (${option.shortcut})`}
              data-promotion-piece={option.key}
            >
              {imagePath && (
                <img
                  className={`${styles.piece} ${
                    isWhite ? styles.pieceWhite : styles.pieceBlack
                  }`}
                  src={imagePath}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                />
              )}
              <span className={styles.shortcut} aria-hidden="true">
                {option.shortcut}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
};

export default PromotionPopover;
