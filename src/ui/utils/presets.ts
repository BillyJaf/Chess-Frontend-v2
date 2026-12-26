import type { PlayerColour } from "../types/types";
import { startingPosition } from "./constants";

export type PlayerColourChoice = PlayerColour | "Random";

export interface PositionPreset {
  id: string;
  label: string;
  fen: string;
  description: string;
}

export const POSITION_PRESETS: readonly PositionPreset[] = [
  {
    id: "standard",
    label: "Standard",
    fen: startingPosition,
    description: "Standard starting position",
  },
  {
    id: "queen-endgame",
    label: "Queen Endgame",
    fen: "6k1/5pp1/p2q3p/8/3P4/7P/3Q1PP1/6K1 w - - 0 1",
    description: "Balanced queen and pawn endgame",
  },
  {
    id: "king-and-pawn",
    label: "King & Pawn",
    fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1",
    description: "Classic king and pawn promotion endgame",
  },
  {
    id: "mate-in-2",
    label: "Mate in 2",
    fen: "kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1",
    description: "White to move — forced mate in 2",
  },
];

const VALID_FEN_PIECE_RE = /^[PNBRQKpnbrqk]$/;

export interface ParsedFenPlacement {
  squares: (string | null)[] | null;
  isValid: boolean;
  activeColor: PlayerColour | null;
}

/**
 * Returns true when the FEN input is empty or matches the standard starting position,
 * allowing NewGameModal to skip POST /validate_fen for instant game starts.
 */
export function isStandardOrBlankFen(fen: string): boolean {
  const trimmed = fen.trim();
  return trimmed === "" || trimmed === startingPosition;
}

/**
 * Finds the preset matching a given FEN string (treating blank input as Standard).
 */
export function findMatchingPreset(fen: string): PositionPreset | null {
  const trimmed = fen.trim();
  if (trimmed === "") {
    return POSITION_PRESETS[0];
  }
  return POSITION_PRESETS.find((preset) => preset.fen === trimmed) ?? null;
}

/**
 * Resolves a player colour choice ("White" | "Black" | "Random") to a concrete side.
 */
export function resolvePlayerColour(
  choice: PlayerColourChoice,
  rng: () => number = Math.random,
): PlayerColour {
  if (choice === "Random") {
    return rng() < 0.5 ? "White" : "Black";
  }
  return choice;
}

/**
 * Parses the piece-placement field (first field) of a FEN string locally into
 * 64 squares ordered from a8 to h1 for live mini-board previews.
 */
export function parseFenPlacement(fen: string): ParsedFenPlacement {
  const trimmed = fen.trim();
  const effectiveFen = trimmed === "" ? startingPosition : trimmed;
  const fields = effectiveFen.split(/\s+/);
  const placement = fields[0] ?? "";
  const ranks = placement.split("/");

  if (ranks.length !== 8) {
    return { squares: null, isValid: false, activeColor: null };
  }

  const squares: (string | null)[] = [];

  for (const rank of ranks) {
    let rankLength = 0;

    for (const ch of rank) {
      if (ch >= "1" && ch <= "8") {
        const emptyCount = Number(ch);
        rankLength += emptyCount;
        for (let i = 0; i < emptyCount; i++) {
          squares.push(null);
        }
      } else if (VALID_FEN_PIECE_RE.test(ch)) {
        rankLength += 1;
        squares.push(ch);
      } else {
        return { squares: null, isValid: false, activeColor: null };
      }

      if (rankLength > 8) {
        return { squares: null, isValid: false, activeColor: null };
      }
    }

    if (rankLength !== 8) {
      return { squares: null, isValid: false, activeColor: null };
    }
  }

  const activeColor: PlayerColour | null =
    fields[1] === "w" ? "White" : fields[1] === "b" ? "Black" : null;

  return {
    squares,
    isValid: true,
    activeColor,
  };
}
