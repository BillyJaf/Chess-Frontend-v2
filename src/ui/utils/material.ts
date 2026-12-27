import type { HistoryEntry, PlayerColour } from "../types/types";
import { startingPosition } from "./constants";

export type WhitePieceType = "Q" | "R" | "B" | "N" | "P";
export type BlackPieceType = "q" | "r" | "b" | "n" | "p";
export type CapturablePieceType = WhitePieceType | BlackPieceType;

export type MaterialTimelineEntry = Pick<HistoryEntry, "fen" | "sanMove">;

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

function countTotalWhitePieces(counts: WhitePieceCounts): number {
  let total = 0;
  for (const piece of WHITE_PIECE_ORDER) {
    total += counts[piece];
  }
  return total;
}

function countTotalBlackPieces(counts: BlackPieceCounts): number {
  let total = 0;
  for (const piece of BLACK_PIECE_ORDER) {
    total += counts[piece];
  }
  return total;
}

function toCapturedWhiteGroups(counts: WhitePieceCounts): CapturedPieceGroup[] {
  const captured: CapturedPieceGroup[] = [];
  for (const piece of WHITE_PIECE_ORDER) {
    const count = counts[piece];
    if (count > 0) {
      captured.push({ piece, count });
    }
  }
  return captured;
}

function toCapturedBlackGroups(counts: BlackPieceCounts): CapturedPieceGroup[] {
  const captured: CapturedPieceGroup[] = [];
  for (const piece of BLACK_PIECE_ORDER) {
    const count = counts[piece];
    if (count > 0) {
      captured.push({ piece, count });
    }
  }
  return captured;
}

function buildMaterialSummaryFromCounts(
  current: BoardPieceCounts,
  whiteCaptured: CapturedPieceGroup[],
  blackCaptured: CapturedPieceGroup[],
): MaterialSummary {
  const whiteScore = computeWhiteScore(current.white);
  const blackScore = computeBlackScore(current.black);
  const balance = whiteScore - blackScore;

  return {
    White: {
      // White's strip shows Black's pieces captured by White.
      capturedPieces: whiteCaptured,
      materialScore: whiteScore,
      materialAdvantage: balance > 0 ? balance : 0,
    },
    Black: {
      // Black's strip shows White's pieces captured by Black.
      capturedPieces: blackCaptured,
      materialScore: blackScore,
      materialAdvantage: balance < 0 ? -balance : 0,
    },
    balance,
  };
}

function inferMovingSideForCapture(
  prevFen: string,
  nextFen: string,
  prevCounts: BoardPieceCounts,
  nextCounts: BoardPieceCounts,
): PlayerColour | null {
  const sideBefore = getSideToMoveFromFen(prevFen);
  if (sideBefore !== null) {
    return sideBefore;
  }

  const sideAfter = getSideToMoveFromFen(nextFen);
  if (sideAfter !== null) {
    return sideAfter === "White" ? "Black" : "White";
  }

  // Fallback for placement-only FENs without an active-color field:
  // on any legal capture (including promotion captures), the capturing side's
  // total piece count stays constant while the opponent's drops.
  const whiteDelta =
    countTotalWhitePieces(prevCounts.white) -
    countTotalWhitePieces(nextCounts.white);
  const blackDelta =
    countTotalBlackPieces(prevCounts.black) -
    countTotalBlackPieces(nextCounts.black);

  if (blackDelta > 0 && whiteDelta <= 0) {
    return "White";
  }
  if (whiteDelta > 0 && blackDelta <= 0) {
    return "Black";
  }

  return null;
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

  return buildMaterialSummaryFromCounts(
    current,
    computeCapturedBlackPieces(baseline.black, current.black),
    computeCapturedWhitePieces(baseline.white, current.white),
  );
}

/**
 * Computes each side's captured opponent pieces (sorted Q, R, B, N, P) by
 * walking timeline[1..displayedPly] and diffing opponent piece counts on
 * capture plies (naturally handling en passant, promotions, and promotion
 * captures), while computing on-board material advantage directly from the
 * displayed FEN.
 */
export function computeMaterialSummaryFromTimeline(
  timeline: readonly MaterialTimelineEntry[],
  displayedPly: number,
  initialFen: string = startingPosition,
): MaterialSummary {
  if (timeline.length === 0) {
    return buildMaterialSummaryFromCounts(
      countPiecesFromFen(initialFen),
      [],
      [],
    );
  }

  const endPly = Number.isNaN(displayedPly)
    ? 0
    : Math.max(0, Math.min(Math.floor(displayedPly), timeline.length - 1));

  const capturedByWhite = createEmptyBlackCounts();
  const capturedByBlack = createEmptyWhiteCounts();

  for (let i = 1; i <= endPly; i++) {
    const entry = timeline[i];
    if (!entry.sanMove?.includes("x")) {
      continue;
    }

    const prevFen = timeline[i - 1].fen;
    const nextFen = entry.fen;
    const prevCounts = countPiecesFromFen(prevFen);
    const nextCounts = countPiecesFromFen(nextFen);
    const movingSide = inferMovingSideForCapture(
      prevFen,
      nextFen,
      prevCounts,
      nextCounts,
    );

    if (movingSide === "White") {
      for (const piece of BLACK_PIECE_ORDER) {
        const lost = prevCounts.black[piece] - nextCounts.black[piece];
        if (lost > 0) {
          capturedByWhite[piece] += lost;
        }
      }
    } else if (movingSide === "Black") {
      for (const piece of WHITE_PIECE_ORDER) {
        const lost = prevCounts.white[piece] - nextCounts.white[piece];
        if (lost > 0) {
          capturedByBlack[piece] += lost;
        }
      }
    }
  }

  return buildMaterialSummaryFromCounts(
    countPiecesFromFen(timeline[endPly].fen),
    toCapturedBlackGroups(capturedByWhite),
    toCapturedWhiteGroups(capturedByBlack),
  );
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
