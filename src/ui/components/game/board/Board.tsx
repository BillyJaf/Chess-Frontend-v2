import React, { useCallback, useState } from "react";
import { useGameSettings } from "../../../context/GameSettingsContext";
import PromotionPopover from "../promote/PromotionPopover";
import MoveArrowOverlay, { type DrawnArrow } from "./MoveArrowOverlay";
import PieceBoard from "./PieceBoard";
import TileBoard from "./TileBoard";
import styles from "./Board.module.css";

const Board: React.FC = () => {
  const { gameId, displayedEntry } = useGameSettings();

  const [markedSquares, setMarkedSquares] = useState<Set<string>>(
    () => new Set(),
  );
  const [drawnArrows, setDrawnArrows] = useState<DrawnArrow[]>([]);
  const [draftArrow, setDraftArrow] = useState<DrawnArrow | null>(null);

  const positionKey = `${gameId}:${displayedEntry.ply}:${displayedEntry.fen}`;
  const [prevPositionKey, setPrevPositionKey] = useState(positionKey);
  if (positionKey !== prevPositionKey) {
    setPrevPositionKey(positionKey);
    if (markedSquares.size > 0) {
      setMarkedSquares(new Set());
    }
    if (drawnArrows.length > 0) {
      setDrawnArrows([]);
    }
    if (draftArrow !== null) {
      setDraftArrow(null);
    }
  }

  const handleToggleMarkedSquare = useCallback((square: string) => {
    setMarkedSquares((prev) => {
      const next = new Set(prev);
      if (next.has(square)) {
        next.delete(square);
      } else {
        next.add(square);
      }
      return next;
    });
  }, []);

  const handleToggleDrawnArrow = useCallback((from: string, to: string) => {
    if (from === to) {
      return;
    }
    setDrawnArrows((prev) => {
      const existingIndex = prev.findIndex(
        (arrow) => arrow.from === from && arrow.to === to,
      );
      if (existingIndex !== -1) {
        return [
          ...prev.slice(0, existingIndex),
          ...prev.slice(existingIndex + 1),
        ];
      }
      return [...prev, { from, to }];
    });
  }, []);

  const handleClearAnnotations = useCallback(() => {
    setMarkedSquares((prev) => (prev.size === 0 ? prev : new Set()));
    setDrawnArrows((prev) => (prev.length === 0 ? prev : []));
    setDraftArrow((prev) => (prev === null ? prev : null));
  }, []);

  return (
    <div className={styles.board} data-chess-board="true">
      <TileBoard markedSquares={markedSquares} />
      <PieceBoard
        onToggleMarkedSquare={handleToggleMarkedSquare}
        onToggleDrawnArrow={handleToggleDrawnArrow}
        onDraftArrowChange={setDraftArrow}
        onClearAnnotations={handleClearAnnotations}
      />
      <MoveArrowOverlay drawnArrows={drawnArrows} draftArrow={draftArrow} />
      <PromotionPopover />
    </div>
  );
};

export default Board;
