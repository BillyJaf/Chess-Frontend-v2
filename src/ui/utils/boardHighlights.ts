import type { LegalMoves } from "../types/types";

const FILES = "abcdefgh";
const SQUARE_RE = /^[a-h][1-8]$/;

export type LegalTargetKind = "move" | "capture";

export interface UciMoveSquares {
  from: string;
  to: string;
}

export interface SquareHighlightsInput {
  fen: string;
  uciMove: string | null;
  sanMove: string | null;
  selectedOrigin: string | null;
  legalMoves: LegalMoves;
  hintMove?: string | null;
}

export interface SquareHighlights {
  lastMoveFrom: string | null;
  lastMoveTo: string | null;
  checkKingSquare: string | null;
  selectedOrigin: string | null;
  legalTargets: Map<string, LegalTargetKind>;
  hintFrom: string | null;
  hintTo: string | null;
}

export function parseUciMoveSquares(
  uciMove: string | null | undefined,
): UciMoveSquares | null {
  if (!uciMove || uciMove.length < 4) {
    return null;
  }

  const from = uciMove.slice(0, 2);
  const to = uciMove.slice(2, 4);

  if (!SQUARE_RE.test(from) || !SQUARE_RE.test(to)) {
    return null;
  }

  return { from, to };
}

export function isCheckSan(sanMove: string | null | undefined): boolean {
  if (!sanMove) {
    return false;
  }
  return sanMove.endsWith("+") || sanMove.endsWith("#");
}

export function findSideToMoveKingSquare(fen: string): string | null {
  const fields = fen.trim().split(/\s+/);
  if (fields.length < 2) {
    return null;
  }

  const placement = fields[0];
  const activeColor = fields[1];
  if (activeColor !== "w" && activeColor !== "b") {
    return null;
  }

  const targetKing = activeColor === "w" ? "K" : "k";
  const ranks = placement.split("/");
  if (ranks.length !== 8) {
    return null;
  }

  for (let rankIndex = 0; rankIndex < 8; rankIndex++) {
    let fileIndex = 0;
    for (const ch of ranks[rankIndex]) {
      if (ch >= "1" && ch <= "8") {
        fileIndex += Number(ch);
      } else {
        if (ch === targetKing && fileIndex < 8) {
          return `${FILES[fileIndex]}${8 - rankIndex}`;
        }
        fileIndex += 1;
      }
    }
  }

  return null;
}

export function computeSquareHighlights({
  fen,
  uciMove,
  sanMove,
  selectedOrigin,
  legalMoves,
  hintMove = null,
}: SquareHighlightsInput): SquareHighlights {
  const lastMove = parseUciMoveSquares(uciMove);
  const hint = parseUciMoveSquares(hintMove);
  const checkKingSquare = isCheckSan(sanMove)
    ? findSideToMoveKingSquare(fen)
    : null;

  const legalTargets = new Map<string, LegalTargetKind>();
  if (selectedOrigin) {
    for (const move of legalMoves[selectedOrigin] ?? []) {
      const targetSquare = move.endSquare.slice(0, 2);
      if (!SQUARE_RE.test(targetSquare)) {
        continue;
      }
      const isCapture = move.sanMove.includes("x");
      const existing = legalTargets.get(targetSquare);
      if (isCapture || existing === "capture") {
        legalTargets.set(targetSquare, "capture");
      } else {
        legalTargets.set(targetSquare, "move");
      }
    }
  }

  return {
    lastMoveFrom: lastMove?.from ?? null,
    lastMoveTo: lastMove?.to ?? null,
    checkKingSquare,
    selectedOrigin,
    legalTargets,
    hintFrom: hint?.from ?? null,
    hintTo: hint?.to ?? null,
  };
}
