import type {
  HistoryEntry,
  LegalMoves,
  PlayerColour,
  UIPossibleGameState,
} from "../types/types";
import { parseUciMoveSquares, type UciMoveSquares } from "./boardHighlights";
import { ranksAndFiles } from "./helpers";

const SQUARE_RE = /^[a-h][1-8]$/;

const CASTLING_ROOK_MOVES: Record<string, UciMoveSquares> = {
  e1g1: { from: "h1", to: "f1" },
  e1c1: { from: "a1", to: "d1" },
  e8g8: { from: "h8", to: "f8" },
  e8c8: { from: "a8", to: "d8" },
};

export interface BoardRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface GridCoords {
  row: number;
  col: number;
}

export interface PieceGlide {
  /** Horizontal offset from destination back to origin in square widths. */
  dxSquares: number;
  /** Vertical offset from destination back to origin in square heights. */
  dySquares: number;
  /** Unique key per move transition so repeated moves to a square re-trigger animation. */
  key: string;
}

export interface BoardTransitionSnapshot {
  gameId: number;
  boardOrientation: PlayerColour;
  entry: Pick<HistoryEntry, "ply" | "uciMove" | "sanMove">;
}

export interface SuppressedDragGlide {
  gameId: number;
  ply: number;
  from: string;
  to: string;
}

export type PromotionPieceKey = "q" | "r" | "b" | "n";

export interface PromotionOption {
  key: PromotionPieceKey;
  piece: string;
  name: string;
  shortcut: "Q" | "R" | "B" | "N";
}

export interface PromotionAnchor {
  startSquare: string;
  targetSquare: string;
  colour: PlayerColour;
  col: number;
  row: number;
  direction: "down" | "up";
  options: readonly PromotionOption[];
}

export function computePromotionAnchor(
  promotionMove: string | null | undefined,
  boardOrientation: PlayerColour,
  fallbackColour: PlayerColour = "White",
): PromotionAnchor | null {
  if (!promotionMove || promotionMove.length < 4) {
    return null;
  }

  const startSquare = promotionMove.slice(0, 2);
  const targetSquare = promotionMove.slice(2, 4);
  if (!SQUARE_RE.test(startSquare) || !SQUARE_RE.test(targetSquare)) {
    return null;
  }

  const coords = squareToGridCoords(targetSquare, boardOrientation);
  if (!coords) {
    return null;
  }

  const targetRank = targetSquare[1];
  const colour: PlayerColour =
    targetRank === "8"
      ? "White"
      : targetRank === "1"
        ? "Black"
        : fallbackColour;

  const isWhite = colour === "White";
  const direction: "down" | "up" = coords.row < 4 ? "down" : "up";

  const options: PromotionOption[] = [
    { key: "q", piece: isWhite ? "Q" : "q", name: "Queen", shortcut: "Q" },
    { key: "r", piece: isWhite ? "R" : "r", name: "Rook", shortcut: "R" },
    { key: "b", piece: isWhite ? "B" : "b", name: "Bishop", shortcut: "B" },
    { key: "n", piece: isWhite ? "N" : "n", name: "Knight", shortcut: "N" },
  ];

  return {
    startSquare,
    targetSquare,
    colour,
    col: coords.col,
    row: coords.row,
    direction,
    options,
  };
}

export function squareToGridCoords(
  square: string,
  boardOrientation: PlayerColour,
): GridCoords | null {
  if (!SQUARE_RE.test(square)) {
    return null;
  }

  const fileIndex = square.charCodeAt(0) - 97; // a -> 0 .. h -> 7
  const rankIndex = Number(square[1]) - 1; // 1 -> 0 .. 8 -> 7

  if (boardOrientation === "White") {
    return {
      row: 7 - rankIndex,
      col: fileIndex,
    };
  }

  return {
    row: rankIndex,
    col: 7 - fileIndex,
  };
}

export function pointToSquare(
  clientX: number,
  clientY: number,
  boardRect: BoardRect,
  boardOrientation: PlayerColour,
): string | null {
  if (boardRect.width <= 0 || boardRect.height <= 0) {
    return null;
  }

  const relX = clientX - boardRect.left;
  const relY = clientY - boardRect.top;

  if (
    relX < 0 ||
    relX >= boardRect.width ||
    relY < 0 ||
    relY >= boardRect.height
  ) {
    return null;
  }

  const col = Math.min(
    7,
    Math.max(0, Math.floor((relX / boardRect.width) * 8)),
  );
  const row = Math.min(
    7,
    Math.max(0, Math.floor((relY / boardRect.height) * 8)),
  );
  const squares = ranksAndFiles(boardOrientation);
  return squares[row * 8 + col] ?? null;
}

export function getCastlingRookMove(
  uciMove: string | null | undefined,
  sanMove: string | null | undefined,
): UciMoveSquares | null {
  if (!sanMove || !sanMove.startsWith("O-O")) {
    return null;
  }

  const kingMove = parseUciMoveSquares(uciMove);
  if (!kingMove) {
    return null;
  }

  return CASTLING_ROOK_MOVES[`${kingMove.from}${kingMove.to}`] ?? null;
}

export function findLegalMoveForTarget(
  legalMoves: LegalMoves,
  originSquare: string,
  targetSquare: string,
): UIPossibleGameState | undefined {
  return (legalMoves[originSquare] ?? []).find(
    (possibleGameState) =>
      possibleGameState.endSquare.slice(0, 2) === targetSquare,
  );
}

export function getLegalDestinationSquares(
  legalMoves: LegalMoves,
  selectedSquare: string | null,
): Set<string> {
  const destinations = new Set<string>();
  if (!selectedSquare) {
    return destinations;
  }

  for (const move of legalMoves[selectedSquare] ?? []) {
    const targetSquare = move.endSquare.slice(0, 2);
    if (SQUARE_RE.test(targetSquare)) {
      destinations.add(targetSquare);
    }
  }

  return destinations;
}

function buildGlide(
  from: string,
  to: string,
  boardOrientation: PlayerColour,
  key: string,
): PieceGlide | null {
  const fromCoords = squareToGridCoords(from, boardOrientation);
  const toCoords = squareToGridCoords(to, boardOrientation);

  if (!fromCoords || !toCoords) {
    return null;
  }

  const dxSquares = fromCoords.col - toCoords.col;
  const dySquares = fromCoords.row - toCoords.row;

  if (dxSquares === 0 && dySquares === 0) {
    return null;
  }

  return {
    dxSquares,
    dySquares,
    key,
  };
}

export function computePieceGlides(
  prev: BoardTransitionSnapshot,
  curr: BoardTransitionSnapshot,
  suppressedDrag?: SuppressedDragGlide | null,
): Record<string, PieceGlide> {
  if (prev.gameId !== curr.gameId) {
    return {};
  }

  if (prev.boardOrientation !== curr.boardOrientation) {
    return {};
  }

  const plyDiff = curr.entry.ply - prev.entry.ply;
  const orientation = curr.boardOrientation;
  const glides: Record<string, PieceGlide> = {};

  if (plyDiff === 1) {
    const move = parseUciMoveSquares(curr.entry.uciMove);
    if (!move) {
      return {};
    }

    const skipPrimary =
      suppressedDrag !== null &&
      suppressedDrag !== undefined &&
      suppressedDrag.gameId === curr.gameId &&
      suppressedDrag.ply === curr.entry.ply &&
      suppressedDrag.from === move.from &&
      suppressedDrag.to === move.to;

    if (!skipPrimary) {
      const primaryGlide = buildGlide(
        move.from,
        move.to,
        orientation,
        `${curr.gameId}-${curr.entry.ply}-${move.to}`,
      );
      if (primaryGlide) {
        glides[move.to] = primaryGlide;
      }
    }

    const rookMove = getCastlingRookMove(
      curr.entry.uciMove,
      curr.entry.sanMove,
    );
    if (rookMove) {
      const rookGlide = buildGlide(
        rookMove.from,
        rookMove.to,
        orientation,
        `${curr.gameId}-${curr.entry.ply}-${rookMove.to}`,
      );
      if (rookGlide) {
        glides[rookMove.to] = rookGlide;
      }
    }

    return glides;
  }

  if (plyDiff === -1) {
    const move = parseUciMoveSquares(prev.entry.uciMove);
    if (!move) {
      return {};
    }

    const reversePrimary = buildGlide(
      move.to,
      move.from,
      orientation,
      `${curr.gameId}-${curr.entry.ply}-rev-${move.from}`,
    );
    if (reversePrimary) {
      glides[move.from] = reversePrimary;
    }

    const rookMove = getCastlingRookMove(
      prev.entry.uciMove,
      prev.entry.sanMove,
    );
    if (rookMove) {
      const reverseRook = buildGlide(
        rookMove.to,
        rookMove.from,
        orientation,
        `${curr.gameId}-${curr.entry.ply}-rev-${rookMove.from}`,
      );
      if (reverseRook) {
        glides[rookMove.from] = reverseRook;
      }
    }

    return glides;
  }

  return {};
}
