import type { GameOver } from "../../api/types";

export type PlayerColour = "White" | "Black";

export type LegalMoves = { [startSquare: string]: UIPossibleGameState[] };

export interface UICurrentGameState {
  gameOver: GameOver | null;
  uciMove: string | null;
  sanMove: string | null;
  fen: string;
  legalMoves: LegalMoves;
}

export interface UILegalMoves {
  gameOver: GameOver | null;
  legalMoves: LegalMoves;
}

export interface UIPossibleGameState {
  endSquare: string;
  resultingFEN: string;
  sanMove: string;
  gameOver: GameOver | null;
}

export interface UIValidFen {
  valid: boolean;
  error: string | null;
}

export interface HistoryEntry {
  ply: number; // 0 = starting position, 1 = first half-move, ...
  fen: string;
  uciMove: string | null; // null at ply 0
  sanMove: string | null; // null at ply 0
  gameOver: GameOver | null;
  legalMoves?: LegalMoves; // cached from /legal_moves or /best_move
}

export type LocalTermination =
  | { kind: "backend"; result: GameOver }
  | { kind: "resignation"; winner: PlayerColour };

export type FailedRequestKind = "initial" | "bot_move" | "legal_moves";

export interface FailedRequest {
  kind: FailedRequestKind;
  fen: string;
  message: string;
}

export interface HintSuggestion {
  uciMove: string;
  sanMove: string;
}
