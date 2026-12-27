import React, { useId } from "react";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import type { PlayerColour } from "../../../types/types";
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

export interface DrawnArrow {
  from: string;
  to: string;
}

export interface MoveArrowOverlayProps {
  drawnArrows?: readonly DrawnArrow[];
  draftArrow?: DrawnArrow | null;
}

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

function buildArrowForSquares(
  from: string,
  to: string,
  boardOrientation: PlayerColour,
): ArrowGeometry | null {
  if (from === to) {
    return null;
  }

  const fromCoords = squareToGridCoords(from, boardOrientation);
  const toCoords = squareToGridCoords(to, boardOrientation);
  if (!fromCoords || !toCoords) {
    return null;
  }

  return buildArrowGeometry(
    from,
    to,
    fromCoords.col,
    fromCoords.row,
    toCoords.col,
    toCoords.row,
  );
}

const MoveArrowOverlay: React.FC<MoveArrowOverlayProps> = ({
  drawnArrows = [],
  draftArrow = null,
}) => {
  const { hintMove } = useGameVisuals();
  const { boardOrientation } = useGameSettings();
  const shadowFilterId = useId();

  const parsedHint = parseUciMoveSquares(hintMove);
  const hintGeometry = parsedHint
    ? buildArrowForSquares(parsedHint.from, parsedHint.to, boardOrientation)
    : null;

  const drawnGeometries: ArrowGeometry[] = [];
  for (const arrow of drawnArrows) {
    const geometry = buildArrowForSquares(
      arrow.from,
      arrow.to,
      boardOrientation,
    );
    if (geometry) {
      drawnGeometries.push(geometry);
    }
  }

  const isTogglingExistingArrow =
    draftArrow !== null &&
    drawnArrows.some(
      (arrow) => arrow.from === draftArrow.from && arrow.to === draftArrow.to,
    );

  const draftGeometry =
    draftArrow && !isTogglingExistingArrow
      ? buildArrowForSquares(draftArrow.from, draftArrow.to, boardOrientation)
      : null;

  if (!hintGeometry && drawnGeometries.length === 0 && !draftGeometry) {
    return null;
  }

  return (
    <svg
      className={styles.moveArrowOverlay}
      viewBox="0 0 800 800"
      aria-hidden="true"
      focusable="false"
      data-hint-arrow={hintGeometry ? "true" : undefined}
      data-hint-from={hintGeometry?.from}
      data-hint-to={hintGeometry?.to}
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
      {hintGeometry && (
        <path
          key={`hint-${hintGeometry.from}-${hintGeometry.to}-${boardOrientation}`}
          d={hintGeometry.path}
          fill="rgba(56, 189, 248, 0.86)"
          stroke="rgba(12, 74, 110, 0.6)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          filter={`url(#${shadowFilterId})`}
          className={styles.hintArrowPath}
        />
      )}
      {drawnGeometries.map((geometry) => {
        const isBeingToggledOff =
          isTogglingExistingArrow &&
          draftArrow?.from === geometry.from &&
          draftArrow?.to === geometry.to;

        return (
          <path
            key={`drawn-${geometry.from}-${geometry.to}-${boardOrientation}`}
            d={geometry.path}
            fill="rgba(245, 158, 11, 0.84)"
            stroke="rgba(146, 64, 14, 0.62)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            opacity={isBeingToggledOff ? 0.45 : undefined}
            filter={`url(#${shadowFilterId})`}
            data-drawn-arrow="true"
            data-arrow-from={geometry.from}
            data-arrow-to={geometry.to}
          />
        );
      })}
      {draftGeometry && (
        <path
          d={draftGeometry.path}
          fill="rgba(245, 158, 11, 0.5)"
          stroke="rgba(146, 64, 14, 0.42)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          filter={`url(#${shadowFilterId})`}
          data-draft-arrow="true"
          data-arrow-from={draftGeometry.from}
          data-arrow-to={draftGeometry.to}
        />
      )}
    </svg>
  );
};

export default MoveArrowOverlay;
