import type { PlayerColour } from "../types/types";
import { startingPosition } from "./constants";

export type WhitePieceType = "Q" | "R" | "B" | "N" | "P";
export type BlackPieceType = "q" | "r" | "b" | "n" | "p";
export type CapturablePieceType = WhitePieceType | BlackPieceType;

export interface CapturedPieceGroup {
  piece: CapturablePieceType;
  count: number;
}

export interface SideMaterial {
  /** Opponent pieces captured by this side, sorted by value (Q, R, B, N, P). */
  capturedPieces: CapturedPieceGroup[];
  /** On-board material score for this side (P=1, N=3, B=3, R=5, Q=9). */
  materialScore: number;
  /** Positive material lead over the opponent, or 0 if tied/behind. */
  materialAdvantage: number;
}

export interface MaterialSummary {
  White: SideMaterial;
  Black: SideMaterial;
  /** Signed material balance from White's perspective (whiteScore - blackScore). */
  balance: number;
}

export const PIECE_VALUES: Record<CapturablePieceType, number> = {
  Q: 9,
  R: 5,
  B: 3,
  N: 3,
  P: 1,
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

const WHITE_PIECE_ORDER: readonly WhitePieceType[] = ["Q", "R", "B", "N", "P"];
const BLACK_PIECE_ORDER: readonly BlackPieceType[] = ["q", "r", "b", "n", "p"];

const WHITE_NON_PAWN_TYPES: readonly Exclude<WhitePieceType, "P">[] = [
  "Q",
  "R",
  "B",
  "N",
];
const BLACK_NON_PAWN_TYPES: readonly Exclude<BlackPieceType, "p">[] = [
  "q",
  "r",
  "b",
  "n",
];

type WhitePieceCounts = Record<WhitePieceType, number>;
type BlackPieceCounts = Record<BlackPieceType, number>;

interface BoardPieceCounts {
  white: WhitePieceCounts;
  black: BlackPieceCounts;
}

const STANDARD_STARTING_COUNTS: BoardPieceCounts = {
  white: { Q: 1, R: 2, B: 2, N: 2, P: 8 },
  black: { q: 1, r: 2, b: 2, n: 2, p: 8 },
};

function createEmptyWhiteCounts(): WhitePieceCounts {
  return { Q: 0, R: 0, B: 0, N: 0, P: 0 };
}

function createEmptyBlackCounts(): BlackPieceCounts {
  return { q: 0, r: 0, b: 0, n: 0, p: 0 };
}

export function countPiecesFromFen(fen: string): BoardPieceCounts {
  const white = createEmptyWhiteCounts();
  const black = createEmptyBlackCounts();
  const placement = fen.trim().split(/\s+/)[0] ?? "";

  for (const ch of placement) {
    switch (ch) {
      case "Q":
      case "R":
      case "B":
      case "N":
      case "P":
        white[ch] += 1;
        break;
      case "q":
      case "r":
      case "b":
      case "n":
      case "p":
        black[ch] += 1;
        break;
      default:
        break;
    }
  }

  return { white, black };
}

function computeWhiteScore(counts: WhitePieceCounts): number {
  let score = 0;
  for (const piece of WHITE_PIECE_ORDER) {
    score += counts[piece] * PIECE_VALUES[piece];
  }
  return score;
}

function computeBlackScore(counts: BlackPieceCounts): number {
  let score = 0;
  for (const piece of BLACK_PIECE_ORDER) {
    score += counts[piece] * PIECE_VALUES[piece];
  }
  return score;
}

function computeCapturedWhitePieces(
  baseline: WhitePieceCounts,
  current: WhitePieceCounts,
): CapturedPieceGroup[] {
  let promotedExtras = 0;
  for (const piece of WHITE_NON_PAWN_TYPES) {
    if (current[piece] > baseline[piece]) {
      promotedExtras += current[piece] - baseline[piece];
    }
  }

  const captured: CapturedPieceGroup[] = [];
  for (const piece of WHITE_PIECE_ORDER) {
    const rawMissing = baseline[piece] - current[piece];
    const adjustedMissing =
      piece === "P" ? rawMissing - promotedExtras : rawMissing;
    const count = Math.max(0, adjustedMissing);
    if (count > 0) {
      captured.push({ piece, count });
    }
  }

  return captured;
}

function computeCapturedBlackPieces(
  baseline: BlackPieceCounts,
  current: BlackPieceCounts,
): CapturedPieceGroup[] {
  let promotedExtras = 0;
  for (const piece of BLACK_NON_PAWN_TYPES) {
    if (current[piece] > baseline[piece]) {
      promotedExtras += current[piece] - baseline[piece];
    }
  }

  const captured: CapturedPieceGroup[] = [];
  for (const piece of BLACK_PIECE_ORDER) {
    const rawMissing = baseline[piece] - current[piece];
    const adjustedMissing =
      piece === "p" ? rawMissing - promotedExtras : rawMissing;
    const count = Math.max(0, adjustedMissing);
    if (count > 0) {
      captured.push({ piece, count });
    }
  }

  return captured;
}

/**
 * Computes each side's captured opponent pieces (sorted Q, R, B, N, P) and
 * true on-board material advantage from the displayed FEN.
 */
export function computeMaterialSummary(
  displayedFen: string,
  initialFen: string = startingPosition,
): MaterialSummary {
  const baseline =
    initialFen.trim() === startingPosition
      ? STANDARD_STARTING_COUNTS
      : countPiecesFromFen(initialFen);
  const current = countPiecesFromFen(displayedFen);

  const whiteScore = computeWhiteScore(current.white);
  const blackScore = computeBlackScore(current.black);
  const balance = whiteScore - blackScore;

  return {
    White: {
      // White's strip shows Black's pieces captured by White.
      capturedPieces: computeCapturedBlackPieces(baseline.black, current.black),
      materialScore: whiteScore,
      materialAdvantage: balance > 0 ? balance : 0,
    },
    Black: {
      // Black's strip shows White's pieces captured by Black.
      capturedPieces: computeCapturedWhitePieces(baseline.white, current.white),
      materialScore: blackScore,
      materialAdvantage: balance < 0 ? -balance : 0,
    },
    balance,
  };
}

/**
 * Extracts the active side to move from the second FEN field ("w" | "b").
 */
export function getSideToMoveFromFen(fen: string): PlayerColour | null {
  const activeColor = fen.trim().split(/\s+/)[1];
  if (activeColor === "w") {
    return "White";
  }
  if (activeColor === "b") {
    return "Black";
  }
  return null;
}
