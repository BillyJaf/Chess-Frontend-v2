import { createContext, useContext } from "react";
import type { BotModel } from "../../api/types";
import type { HintSuggestion, LegalMoves } from "../types/types";

export interface HintCacheKey {
  gameId: number;
  ply: number;
  fen: string;
  botModel: BotModel;
}

export interface ActiveHintState extends HintCacheKey {
  uciMove: string;
  sanMove: string;
}

export type HintToggleDecision =
  | { action: "noop" }
  | { action: "hide" }
  | { action: "show_cached"; hint: ActiveHintState }
  | { action: "fetch" };

export function createHintCacheKey({
  gameId,
  ply,
  fen,
  botModel,
}: HintCacheKey): string {
  return `${gameId}\0${ply}\0${botModel}\0${fen}`;
}

export function resolveHintToggle(params: {
  activeHint: ActiveHintState | null;
  canRequestHint: boolean;
  hintLoading: boolean;
  target: HintCacheKey;
  cache: ReadonlyMap<string, HintSuggestion>;
}): HintToggleDecision {
  const { activeHint, canRequestHint, hintLoading, target, cache } = params;

  if (hintLoading) {
    return { action: "noop" };
  }

  if (activeHint !== null) {
    return { action: "hide" };
  }

  if (!canRequestHint) {
    return { action: "noop" };
  }

  const cached = cache.get(createHintCacheKey(target));
  if (cached) {
    return {
      action: "show_cached",
      hint: {
        ...target,
        uciMove: cached.uciMove,
        sanMove: cached.sanMove,
      },
    };
  }

  return { action: "fetch" };
}

export interface VisualPosition {
  // Visual representation of the game:
  // 64 character string holding all pieces. Blank tiles are represented with 'X'.
  visualFEN: string;
  setVisualFEN: (fenGame: string) => void;
  // Dictionary of legal moves in current position, indexed by starting square:
  visualLegalMoves: LegalMoves;
  // Currently selected origin square (e.g. "e2") for click-to-move or drag-and-drop:
  selectedSquare: string | null;
  setSelectedSquare: (square: string | null) => void;
  // Used if we have just promoted a pawn - opens piece selection modal:
  visualPromotionMove: string | null;
  setVisualPromotionMove: (square: string | null) => void;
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
  // Toggles the displayed hint arrow: hides if visible, re-displays from cache,
  // or fetches a cancellable suggestion via POST /best_move:
  toggleHint: () => void;
  // Cancels any in-flight hint request and hides the displayed hint arrow:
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
