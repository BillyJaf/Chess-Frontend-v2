import React from "react";
import styles from "./TileBoard.module.css";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useUiPreferences } from "../../../context/UiPreferencesContext";
import { computeSquareHighlights } from "../../../utils/boardHighlights";
import { ranksAndFiles } from "../../../utils/helpers";

export interface TileBoardProps {
  markedSquares?: ReadonlySet<string>;
}

const TileBoard: React.FC<TileBoardProps> = ({ markedSquares }) => {
  const { visualLegalMoves, selectedSquare, hintMove } = useGameVisuals();
  const { boardOrientation, displayedEntry } = useGameSettings();
  const { showCoordinates, showLegalMoves } = useUiPreferences();
  const ranksFiles = ranksAndFiles(boardOrientation);

  const highlights = computeSquareHighlights({
    fen: displayedEntry.fen,
    uciMove: displayedEntry.uciMove,
    sanMove: displayedEntry.sanMove,
    selectedOrigin: selectedSquare,
    legalMoves: visualLegalMoves,
    hintMove,
  });

  const squares = [];
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const rankFile = ranksFiles[8 * row + column];
      const isLight = (row + column) % 2 === 0;
      const isSelectedOrigin = rankFile === highlights.selectedOrigin;
      const isLastMoveFrom = rankFile === highlights.lastMoveFrom;
      const isLastMoveTo = rankFile === highlights.lastMoveTo;
      const isLastMove = isLastMoveFrom || isLastMoveTo;
      const isCheckKing = rankFile === highlights.checkKingSquare;
      const isHintSquare =
        rankFile === highlights.hintFrom || rankFile === highlights.hintTo;
      const isMarked = markedSquares?.has(rankFile) ?? false;
      const legalTargetKind = showLegalMoves
        ? highlights.legalTargets.get(rankFile)
        : undefined;
      const rankLabel = showCoordinates && column === 0 ? rankFile[1] : null;
      const fileLabel = showCoordinates && row === 7 ? rankFile[0] : null;

      squares.push(
        <div
          key={`${rankFile}-Tile`}
          className={`${styles.tile} ${isLight ? styles.light : styles.dark}`}
        >
          {isLastMove && !isSelectedOrigin && (
            <div
              className={`${styles.lastMoveOverlay} ${
                isLight ? styles.lastMoveLight : styles.lastMoveDark
              }`}
              data-last-move={isLastMoveFrom ? "from" : "to"}
            />
          )}
          {isHintSquare && <div className={styles.hintOverlay} />}
          {isSelectedOrigin && <div className={styles.originOverlay} />}
          {isMarked && (
            <div
              className={`${styles.markedOverlay} ${
                isLight ? styles.markedLight : styles.markedDark
              }`}
              data-marked-square={rankFile}
            />
          )}
          {isCheckKing && (
            <div className={styles.checkOverlay} data-in-check="true" />
          )}
          {legalTargetKind === "move" && <div className={styles.legalDot} />}
          {legalTargetKind === "capture" && (
            <div className={styles.captureRing} />
          )}
          {rankLabel && (
            <span
              aria-hidden="true"
              className={`${styles.coord} ${styles.rankCoord} ${
                isLight ? styles.coordOnLight : styles.coordOnDark
              }`}
            >
              {rankLabel}
            </span>
          )}
          {fileLabel && (
            <span
              aria-hidden="true"
              className={`${styles.coord} ${styles.fileCoord} ${
                isLight ? styles.coordOnLight : styles.coordOnDark
              }`}
            >
              {fileLabel}
            </span>
          )}
        </div>,
      );
    }
  }

  return <div className={styles.tileBoard}>{squares}</div>;
};

export default TileBoard;
