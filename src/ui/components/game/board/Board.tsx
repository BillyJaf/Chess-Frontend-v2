import React from "react";
import PromotionPopover from "../promote/PromotionPopover";
import MoveArrowOverlay from "./MoveArrowOverlay";
import PieceBoard from "./PieceBoard";
import TileBoard from "./TileBoard";
import styles from "./Board.module.css";

const Board: React.FC = () => {
  return (
    <div className={styles.board} data-chess-board="true">
      <TileBoard />
      <PieceBoard />
      <MoveArrowOverlay />
      <PromotionPopover />
    </div>
  );
};

export default Board;
