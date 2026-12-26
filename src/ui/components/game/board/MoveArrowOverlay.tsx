import React, { useId } from "react";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { parseUciMoveSquares } from "../../../utils/boardHighlights";
import { squareToGridCoords } from "../../../utils/boardInteraction";
import styles from "./Board.module.css";

const TILE_UNIT = 100;
const HALF_TILE = TILE_UNIT / 2;
const START_INSET = 18;
const TIP_INSET = 8;
const HALF_SHAFT = 9.5;
const HALF_HEAD = 25;
const MAX_HEAD_LENGTH = 34;
const MIN_HEAD_LENGTH = 20;

interface ArrowGeometry {
  from: string;
  to: string;
  path: string;
}

function buildArrowGeometry(
  from: string,
  to: string,
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number,
): ArrowGeometry | null {
  const x1 = fromCol * TILE_UNIT + HALF_TILE;
  const y1 = fromRow * TILE_UNIT + HALF_TILE;
  const x2 = toCol * TILE_UNIT + HALF_TILE;
  const y2 = toRow * TILE_UNIT + HALF_TILE;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return null;
  }

  const ux = dx / length;
  const uy = dy / length;
  // Perpendicular vector rotated 90 degrees clockwise in SVG coordinates.
  const px = -uy;
  const py = ux;

  const startX = x1 + ux * START_INSET;
  const startY = y1 + uy * START_INSET;
  const tipX = x2 - ux * TIP_INSET;
  const tipY = y2 - uy * TIP_INSET;

  const availableLength = Math.max(0, length - START_INSET - TIP_INSET);
  const headLength = Math.min(
    MAX_HEAD_LENGTH,
    Math.max(MIN_HEAD_LENGTH, availableLength * 0.45),
  );

  const baseX = tipX - ux * headLength;
  const baseY = tipY - uy * headLength;

  const tailLeftX = startX - px * HALF_SHAFT;
  const tailLeftY = startY - py * HALF_SHAFT;
  const tailRightX = startX + px * HALF_SHAFT;
  const tailRightY = startY + py * HALF_SHAFT;

  const shaftRightX = baseX + px * HALF_SHAFT;
  const shaftRightY = baseY + py * HALF_SHAFT;
  const headRightX = baseX + px * HALF_HEAD;
  const headRightY = baseY + py * HALF_HEAD;

  const headLeftX = baseX - px * HALF_HEAD;
  const headLeftY = baseY - py * HALF_HEAD;
  const shaftLeftX = baseX - px * HALF_SHAFT;
  const shaftLeftY = baseY - py * HALF_SHAFT;

  const fmt = (n: number) => Number(n.toFixed(2));

  const path = [
    `M ${fmt(tailLeftX)} ${fmt(tailLeftY)}`,
    `A ${HALF_SHAFT} ${HALF_SHAFT} 0 0 0 ${fmt(tailRightX)} ${fmt(tailRightY)}`,
    `L ${fmt(shaftRightX)} ${fmt(shaftRightY)}`,
    `L ${fmt(headRightX)} ${fmt(headRightY)}`,
    `L ${fmt(tipX)} ${fmt(tipY)}`,
    `L ${fmt(headLeftX)} ${fmt(headLeftY)}`,
    `L ${fmt(shaftLeftX)} ${fmt(shaftLeftY)}`,
    "Z",
  ].join(" ");

  return { from, to, path };
}

const MoveArrowOverlay: React.FC = () => {
  const { hintMove } = useGameVisuals();
  const { boardOrientation } = useGameSettings();
  const shadowFilterId = useId();

  const parsed = parseUciMoveSquares(hintMove);
  if (!parsed) {
    return null;
  }

  const fromCoords = squareToGridCoords(parsed.from, boardOrientation);
  const toCoords = squareToGridCoords(parsed.to, boardOrientation);
  if (!fromCoords || !toCoords) {
    return null;
  }

  const geometry = buildArrowGeometry(
    parsed.from,
    parsed.to,
    fromCoords.col,
    fromCoords.row,
    toCoords.col,
    toCoords.row,
  );
  if (!geometry) {
    return null;
  }

  return (
    <svg
      className={styles.moveArrowOverlay}
      viewBox="0 0 800 800"
      aria-hidden="true"
      focusable="false"
      data-hint-arrow="true"
      data-hint-from={geometry.from}
      data-hint-to={geometry.to}
    >
      <defs>
        <filter
          id={shadowFilterId}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="4"
            floodColor="#090b10"
            floodOpacity="0.38"
          />
        </filter>
      </defs>
      <path
        key={`${geometry.from}-${geometry.to}-${boardOrientation}`}
        d={geometry.path}
        fill="rgba(56, 189, 248, 0.86)"
        stroke="rgba(12, 74, 110, 0.6)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        filter={`url(#${shadowFilterId})`}
        className={styles.hintArrowPath}
      />
    </svg>
  );
};

export default MoveArrowOverlay;
