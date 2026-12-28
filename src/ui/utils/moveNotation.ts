import type {
  HistoryEntry,
  LocalTermination,
  PlayerColour,
} from "../types/types";

export const FIFTY_MOVE_WARNING_HALFMOVES = 80;

export interface FenMoveMetadata {
  activeColor: PlayerColour;
  halfmoveClock: number;
  fullmoveNumber: number;
}

export interface MoveCell {
  ply: number;
  san: string;
}

export interface MoveRow {
  moveNumber: number;
  white: MoveCell | null;
  black: MoveCell | null;
}

export type TerminationOutcome = "win" | "loss" | "draw";

export interface TerminationSummary {
  headline: string;
  reason: string;
  summary: string;
  outcome: TerminationOutcome;
}

const NON_NEGATIVE_INT_RE = /^\d+$/;

function parseNonNegativeInt(
  token: string | undefined,
  fallback: number,
  minValue: number,
): number {
  if (!token || !NON_NEGATIVE_INT_RE.test(token)) {
    return fallback;
  }
  const parsed = Number.parseInt(token, 10);
  if (!Number.isSafeInteger(parsed) || parsed < minValue) {
    return fallback;
  }
  return parsed;
}

/**
 * Parses side-to-move, halfmove clock, and fullmove number from a FEN string,
 * falling back cleanly to standard starting defaults on partial or malformed inputs.
 */
export function parseFenMoveMetadata(fen: string): FenMoveMetadata {
  const fields = fen.trim().split(/\s+/);
  const activeColor: PlayerColour = fields[1] === "b" ? "Black" : "White";
  const halfmoveClock = parseNonNegativeInt(fields[4], 0, 0);
  const fullmoveNumber = parseNonNegativeInt(fields[5], 1, 1);

  return {
    activeColor,
    halfmoveClock,
    fullmoveNumber,
  };
}

/**
 * Extracts the halfmove clock (plies since last pawn move or capture) from a FEN string.
 */
export function getHalfmoveClockFromFen(fen: string): number {
  return parseFenMoveMetadata(fen).halfmoveClock;
}

/**
 * Pairs played timeline entries (ply >= 1) into numbered White/Black move rows,
 * honouring custom starting FENs that begin on Black's turn or fullmove > 1.
 *
 * Example: a custom FEN starting at fullmove 25 on Black's turn with moves
 * ["Nf6", "e4", "e5"] produces:
 * - Row 1: { moveNumber: 25, white: null, black: { ply: 1, san: "Nf6" } }
 * - Row 2: { moveNumber: 26, white: { ply: 2, san: "e4" }, black: { ply: 3, san: "e5" } }
 */
export function buildMoveRows(
  timeline: readonly HistoryEntry[],
  initialFen?: string,
): MoveRow[] {
  const startFen = initialFen ?? timeline[0]?.fen ?? "";
  const { activeColor, fullmoveNumber } = parseFenMoveMetadata(startFen);

  const rows: MoveRow[] = [];
  let currentMoveNumber = fullmoveNumber;
  let currentTurn: PlayerColour = activeColor;

  for (const entry of timeline) {
    if (entry.ply === 0 || entry.sanMove === null) {
      continue;
    }

    const cell: MoveCell = {
      ply: entry.ply,
      san: entry.sanMove,
    };

    if (currentTurn === "White") {
      rows.push({
        moveNumber: currentMoveNumber,
        white: cell,
        black: null,
      });
      currentTurn = "Black";
    } else {
      const lastRow = rows[rows.length - 1];
      if (lastRow && lastRow.black === null) {
        lastRow.black = cell;
      } else {
        rows.push({
          moveNumber: currentMoveNumber,
          white: null,
          black: cell,
        });
      }
      currentTurn = "White";
      currentMoveNumber += 1;
    }
  }

  return rows;
}

export interface HistoryBannerParts {
  moveLabel: string;
  plyLabel: string;
}

/**
 * Formats the history replay banner into move notation and half-move (ply)
 * progress parts so the ply counter can be anchored in a fixed position.
 *
 * Examples:
 * - ply 0 of 6 -> { moveLabel: "Starting position", plyLabel: "Ply 0 of 6" }
 * - White move 2. Nf3 (ply 3 of 6) -> { moveLabel: "Viewing 2. Nf3", plyLabel: "Ply 3 of 6" }
 * - Black move 1... e5 (ply 2 of 6) -> { moveLabel: "Viewing 1... e5", plyLabel: "Ply 2 of 6" }
 */
export function formatHistoryBannerParts(
  moveRows: readonly MoveRow[],
  activePly: number,
  totalPlies: number,
): HistoryBannerParts {
  const safePly = Math.max(0, activePly);
  const plyLabel = `Ply ${safePly} of ${totalPlies}`;

  if (safePly === 0) {
    return {
      moveLabel: "Starting position",
      plyLabel,
    };
  }

  for (const row of moveRows) {
    if (row.white !== null && row.white.ply === safePly) {
      return {
        moveLabel: `Viewing ${row.moveNumber}. ${row.white.san}`,
        plyLabel,
      };
    }
    if (row.black !== null && row.black.ply === safePly) {
      return {
        moveLabel: `Viewing ${row.moveNumber}... ${row.black.san}`,
        plyLabel,
      };
    }
  }

  return {
    moveLabel: "Viewing history",
    plyLabel,
  };
}

/**
 * Formats the history replay banner label as a single string pairing chess move
 * notation with explicit half-move (ply) progress.
 */
export function formatHistoryBannerLabel(
  moveRows: readonly MoveRow[],
  activePly: number,
  totalPlies: number,
): string {
  const { moveLabel, plyLabel } = formatHistoryBannerParts(
    moveRows,
    activePly,
    totalPlies,
  );
  if (moveLabel === "Viewing history") {
    return `Viewing ${plyLabel}`;
  }
  return `${moveLabel} (${plyLabel})`;
}

/**
 * Formats a player-centric game-over summary for the persistent sidebar banner.
 */
export function formatTerminationSummary(
  termination: LocalTermination,
  playerColour: PlayerColour,
): TerminationSummary {
  if (termination.kind === "resignation") {
    const won = termination.winner === playerColour;
    const headline = won ? "You Won" : "Bot Won";
    const reason = "Resignation";
    return {
      headline,
      reason,
      summary: `${headline} · ${reason}`,
      outcome: won ? "win" : "loss",
    };
  }

  switch (termination.result) {
    case "White":
    case "Black": {
      const won = termination.result === playerColour;
      const headline = won ? "You Won" : "Bot Won";
      const reason = "Checkmate";
      return {
        headline,
        reason,
        summary: `${headline} · ${reason}`,
        outcome: won ? "win" : "loss",
      };
    }
    case "Stalemate":
      return {
        headline: "Draw",
        reason: "Stalemate",
        summary: "Draw · Stalemate",
        outcome: "draw",
      };
    case "InsufficientMaterial":
      return {
        headline: "Draw",
        reason: "Insufficient Material",
        summary: "Draw · Insufficient Material",
        outcome: "draw",
      };
    case "FiftyMoveRule":
      return {
        headline: "Draw",
        reason: "50-Move Rule",
        summary: "Draw · 50-Move Rule",
        outcome: "draw",
      };
  }
}
