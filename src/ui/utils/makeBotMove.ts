import {
  bestMoveResponseToUICurrentGameState,
  legalMovesResponseToUILegalMoves,
} from "../../api/converters";
import { ApiError, fetchBestMove, fetchLegalMoves } from "../../api/client";
import type { BotModel, GameOver } from "../../api/types";
import type {
  FailedRequest,
  HintSuggestion,
  LegalMoves,
  PlayerColour,
  UICurrentGameState,
} from "../types/types";

export function formatApiError(err: unknown): string {
  if (err instanceof ApiError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return `Could not reach the chess backend (${err.message}).`;
  }
  return "Could not reach the chess backend.";
}

export function isBackendConnectivityError(err: unknown): boolean {
  if (
    (err instanceof DOMException || err instanceof Error) &&
    err.name === "AbortError"
  ) {
    return false;
  }
  if (err instanceof ApiError) {
    return err.status >= 500;
  }
  return true;
}

export async function makeBotMove(
  fen: string,
  model: BotModel,
  onSuccess: (gamestate: UICurrentGameState) => void,
  onError: (failedRequest: FailedRequest) => void,
  signal?: AbortSignal,
  onApiError?: (err: unknown) => void,
): Promise<void> {
  try {
    const apiBestMove = await fetchBestMove(fen, model, signal);
    if (signal?.aborted) {
      return;
    }
    const uiCurrentGameState =
      bestMoveResponseToUICurrentGameState(apiBestMove);
    onSuccess(uiCurrentGameState);
  } catch (err) {
    if (signal?.aborted) {
      return;
    }
    onApiError?.(err);
    onError({
      kind: "bot_move",
      fen,
      message: formatApiError(err),
    });
  }
}

export async function loadLegalMovesForPosition(
  fen: string,
  onSuccess: (legalMoves: LegalMoves, gameOver: GameOver | null) => void,
  onError: (failedRequest: FailedRequest) => void,
  signal?: AbortSignal,
  onApiError?: (err: unknown) => void,
): Promise<void> {
  try {
    const legalMovesResponse = await fetchLegalMoves(fen, signal);
    if (signal?.aborted) {
      return;
    }
    const uiLegalMoves = legalMovesResponseToUILegalMoves(legalMovesResponse);
    onSuccess(uiLegalMoves.legalMoves, uiLegalMoves.gameOver);
  } catch (err) {
    if (signal?.aborted) {
      return;
    }
    onApiError?.(err);
    onError({
      kind: "legal_moves",
      fen,
      message: formatApiError(err),
    });
  }
}

export const HINT_BOT_MODEL: BotModel = "advanced";

export async function fetchHintMove(
  fen: string,
  onSuccess: (hint: HintSuggestion) => void,
  onError: (message: string) => void,
  signal?: AbortSignal,
  onApiError?: (err: unknown) => void,
): Promise<void> {
  try {
    const bestMoveResponse = await fetchBestMove(fen, HINT_BOT_MODEL, signal);
    if (signal?.aborted) {
      return;
    }
    onSuccess({
      uciMove: bestMoveResponse.uci_move,
      sanMove: bestMoveResponse.san_move,
    });
  } catch (err) {
    if (signal?.aborted) {
      return;
    }
    onApiError?.(err);
    onError(formatApiError(err));
  }
}

export interface LoadInitialPositionParams {
  fen: string;
  playerColour: PlayerColour;
  botModel: BotModel;
  onLegalMoves: (legalMoves: LegalMoves, gameOver: GameOver | null) => void;
  onBotMove: (gamestate: UICurrentGameState) => void;
  onError: (failedRequest: FailedRequest) => void;
  onApiError?: (err: unknown) => void;
  onBotThinkingChange?: (thinking: boolean) => void;
  signal?: AbortSignal;
}

export async function loadInitialPosition({
  fen,
  playerColour,
  botModel,
  onLegalMoves,
  onBotMove,
  onError,
  onApiError,
  onBotThinkingChange,
  signal,
}: LoadInitialPositionParams): Promise<void> {
  const fenColour: PlayerColour = fen.split(" ")[1] === "w" ? "White" : "Black";

  try {
    if (playerColour === fenColour) {
      const legalMovesResponse = await fetchLegalMoves(fen, signal);
      if (signal?.aborted) {
        return;
      }
      const uiLegalMoves = legalMovesResponseToUILegalMoves(legalMovesResponse);
      onLegalMoves(uiLegalMoves.legalMoves, uiLegalMoves.gameOver);
      return;
    }

    onBotThinkingChange?.(true);
    try {
      const bestMoveResponse = await fetchBestMove(fen, botModel, signal);
      if (signal?.aborted) {
        return;
      }
      const uiCurrentGameState =
        bestMoveResponseToUICurrentGameState(bestMoveResponse);
      onBotMove(uiCurrentGameState);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      // /best_move returns 400 if a custom starting FEN is already game over.
      if (err instanceof ApiError && err.status === 400) {
        const legalMovesResponse = await fetchLegalMoves(fen, signal);
        if (signal?.aborted) {
          return;
        }
        const uiLegalMoves =
          legalMovesResponseToUILegalMoves(legalMovesResponse);
        if (uiLegalMoves.gameOver) {
          onLegalMoves(uiLegalMoves.legalMoves, uiLegalMoves.gameOver);
          return;
        }
      }
      throw err;
    } finally {
      if (!signal?.aborted) {
        onBotThinkingChange?.(false);
      }
    }
  } catch (err) {
    if (signal?.aborted) {
      return;
    }
    onApiError?.(err);
    onError({
      kind: "initial",
      fen,
      message: formatApiError(err),
    });
  }
}
