import { createContext, useContext } from "react";
import type { GameOver } from "../../api/types";
import type { LegalMoves } from "../types/types";

export interface VisualPosition {
  // Visual representation of the game:
  // 64 character string holding all pieces. Blank tiles are represented with 'X'.
  visualFEN: string;
  setVisualFEN: (fenGame: string) => void;
  // Dictionary of legal moves in current position, indexed by starting square:
  visualLegalMoves: LegalMoves;
  setVisualLegalMoves: (legalMoves: LegalMoves) => void;
  // Currently selected origin square (e.g. "e2") for click-to-move or drag-and-drop:
  selectedSquare: string | null;
  setSelectedSquare: (square: string | null) => void;
  // Used if we have just promoted a pawn - opens piece selection modal:
  visualPromotionMove: string | null;
  setVisualPromotionMove: (square: string | null) => void;
  // Used if the game has ended - opens game over modal:
  visualGameOver: GameOver | null;
  setVisualGameOver: (result: GameOver | null) => void;
  // Requests the bot's reply move, cancelling any previous in-flight bot request:
  requestBotMove: (fen: string) => void;
  // Retries the last failed initial or bot_move request, if any:
  retryLastRequest: () => void;
  // True while a /best_move request is in flight:
  botThinking: boolean;
  // Active hint UCI move (e.g. "g1f3") on the player's live turn, if any:
  hintMove: string | null;
  // Active hint SAN move (e.g. "Nf3") for accessible labels/tooltips:
  hintSan: string | null;
  // True while a player-turn Hint /best_move request is in flight:
  hintLoading: boolean;
  // True when requesting a Hint is valid on the player's live turn:
  canRequestHint: boolean;
  // Requests a cancellable hint via POST /best_move without executing the move:
  requestHint: () => void;
  // Cancels any in-flight hint request and clears the displayed hint arrow:
  clearHint: () => void;
  // Steps back to the player's previous turn, aborting any in-flight requests:
  undoMove: () => void;
  // Aborts in-flight requests and ends the game via local resignation:
  resignGame: () => void;
}

export const GameVisualsContext = createContext<VisualPosition | undefined>(
  undefined,
);

export const useGameVisuals = () => {
  const context = useContext(GameVisualsContext);
  if (!context) {
    throw new Error("No Context Provided.");
  }
  return context;
};
