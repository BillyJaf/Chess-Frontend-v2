import type { BotModel, GameOver } from "../../api/types";
import type {
  FailedRequest,
  HistoryEntry,
  LegalMoves,
  LocalTermination,
  PlayerColour,
  UICurrentGameState,
} from "../types/types";
import { startingPosition } from "../utils/constants";
import { getSideToMoveFromFen } from "../utils/material";

export interface GameState {
  gameId: number;
  initialFen: string;
  playerColour: PlayerColour;
  boardOrientation: PlayerColour;
  botModel: BotModel;
  timeline: HistoryEntry[];
  viewPly: number | null;
  termination: LocalTermination | null;
  failedRequest: FailedRequest | null;
  retryNonce: number;
  apiError: string | null;
}

export interface StartNewGameOptions {
  playerColour?: PlayerColour;
  boardOrientation?: PlayerColour;
  botModel?: BotModel;
  initialFen?: string;
}

export interface CommitPlayerMoveInput {
  fen: string;
  uciMove: string;
  sanMove: string;
  gameOver: GameOver | null;
}

export interface CommitBotMoveInput {
  fen: string;
  uciMove: string | null;
  sanMove: string | null;
  gameOver: GameOver | null;
  legalMoves: LegalMoves;
  gameId?: number;
  expectedFen?: string;
}

export interface AttachLegalMovesInput {
  ply: number;
  legalMoves: LegalMoves;
  gameOver?: GameOver | null;
  gameId?: number;
  expectedFen?: string;
}

export type ApiErrorUpdate =
  string | null | ((prev: string | null) => string | null);

export type GameStateAction =
  | { type: "START_NEW_GAME"; options?: StartNewGameOptions }
  | { type: "COMMIT_PLAYER_MOVE"; move: CommitPlayerMoveInput }
  | { type: "COMMIT_BOT_MOVE"; move: CommitBotMoveInput }
  | { type: "ATTACH_LEGAL_MOVES"; input: AttachLegalMovesInput }
  | { type: "SET_BOT_MODEL"; botModel: BotModel }
  | { type: "SET_BOARD_ORIENTATION"; orientation: PlayerColour }
  | { type: "FLIP_BOARD" }
  | { type: "SET_VIEW_PLY"; ply: number | null }
  | { type: "UNDO_TURN" }
  | { type: "RESIGN" }
  | {
      type: "RECORD_FAILED_REQUEST";
      failedRequest: FailedRequest;
      gameId?: number;
    }
  | { type: "CLEAR_FAILED_REQUEST" }
  | { type: "RETRY_LAST_REQUEST" }
  | { type: "SET_API_ERROR"; error: ApiErrorUpdate };

export function oppositeColour(colour: PlayerColour): PlayerColour {
  return colour === "White" ? "Black" : "White";
}

/**
 * Finds the most recent prior ply where it was the player's live turn
 * (normally 2 plies back on the player's turn, or 1 ply back while the bot
 * is thinking). Returns null when no prior player turn exists.
 */
export function findUndoTargetPly(
  timeline: readonly HistoryEntry[],
  playerColour: PlayerColour,
): number | null {
  for (let i = timeline.length - 2; i >= 0; i--) {
    const entry = timeline[i];
    if (
      entry.gameOver === null &&
      getSideToMoveFromFen(entry.fen) === playerColour
    ) {
      return i;
    }
  }
  return null;
}

export function createInitialEntry(fen: string): HistoryEntry {
  return {
    ply: 0,
    fen,
    uciMove: null,
    sanMove: null,
    gameOver: null,
  };
}

export function createInitialGameState(
  options?: StartNewGameOptions,
): GameState {
  const playerColour = options?.playerColour ?? "White";
  const boardOrientation = options?.boardOrientation ?? playerColour;
  const botModel = options?.botModel ?? "intermediate";
  const initialFen = options?.initialFen ?? startingPosition;

  return {
    gameId: 1,
    initialFen,
    playerColour,
    boardOrientation,
    botModel,
    timeline: [createInitialEntry(initialFen)],
    viewPly: null,
    termination: null,
    failedRequest: null,
    retryNonce: 0,
    apiError: null,
  };
}

export function gameStateReducer(
  state: GameState,
  action: GameStateAction,
): GameState {
  switch (action.type) {
    case "START_NEW_GAME": {
      const nextPlayerColour =
        action.options?.playerColour ?? state.playerColour;
      const nextBoardOrientation =
        action.options?.boardOrientation ?? nextPlayerColour;
      const nextBotModel = action.options?.botModel ?? state.botModel;
      const nextInitialFen = action.options?.initialFen ?? startingPosition;

      return {
        gameId: state.gameId + 1,
        initialFen: nextInitialFen,
        playerColour: nextPlayerColour,
        boardOrientation: nextBoardOrientation,
        botModel: nextBotModel,
        timeline: [createInitialEntry(nextInitialFen)],
        viewPly: null,
        termination: null,
        failedRequest: null,
        retryNonce: state.retryNonce,
        apiError: null,
      };
    }

    case "COMMIT_PLAYER_MOVE": {
      if (state.termination !== null) {
        return state;
      }

      const { fen, uciMove, sanMove, gameOver } = action.move;
      const nextEntry: HistoryEntry = {
        ply: state.timeline.length,
        fen,
        uciMove,
        sanMove,
        gameOver,
      };

      return {
        ...state,
        timeline: [...state.timeline, nextEntry],
        viewPly: null,
        termination:
          gameOver !== null ? { kind: "backend", result: gameOver } : null,
        failedRequest: null,
        apiError: null,
      };
    }

    case "COMMIT_BOT_MOVE": {
      const {
        fen,
        uciMove,
        sanMove,
        gameOver,
        legalMoves,
        gameId,
        expectedFen,
      } = action.move;

      if (gameId !== undefined && gameId !== state.gameId) {
        return state;
      }
      if (state.termination !== null) {
        return state;
      }

      const latest = state.timeline[state.timeline.length - 1];
      if (expectedFen !== undefined && latest.fen !== expectedFen) {
        return state;
      }

      const nextEntry: HistoryEntry = {
        ply: state.timeline.length,
        fen,
        uciMove,
        sanMove,
        gameOver,
        legalMoves,
      };

      return {
        ...state,
        timeline: [...state.timeline, nextEntry],
        termination:
          gameOver !== null ? { kind: "backend", result: gameOver } : null,
        failedRequest: null,
        apiError: null,
      };
    }

    case "ATTACH_LEGAL_MOVES": {
      const { ply, legalMoves, gameOver, gameId, expectedFen } = action.input;

      if (gameId !== undefined && gameId !== state.gameId) {
        return state;
      }
      if (ply < 0 || ply >= state.timeline.length) {
        return state;
      }

      const target = state.timeline[ply];
      if (expectedFen !== undefined && target.fen !== expectedFen) {
        return state;
      }

      const nextGameOver = gameOver !== undefined ? gameOver : target.gameOver;
      const updatedEntry: HistoryEntry = {
        ...target,
        legalMoves,
        gameOver: nextGameOver,
      };

      const nextTimeline = state.timeline.slice();
      nextTimeline[ply] = updatedEntry;

      const isLatest = ply === state.timeline.length - 1;
      const nextTermination: LocalTermination | null =
        isLatest && nextGameOver !== null && state.termination === null
          ? { kind: "backend", result: nextGameOver }
          : state.termination;

      return {
        ...state,
        timeline: nextTimeline,
        termination: nextTermination,
        failedRequest: isLatest ? null : state.failedRequest,
        apiError: isLatest ? null : state.apiError,
      };
    }

    case "SET_BOT_MODEL": {
      if (action.botModel === state.botModel) {
        return state;
      }
      return {
        ...state,
        botModel: action.botModel,
      };
    }

    case "SET_BOARD_ORIENTATION": {
      if (action.orientation === state.boardOrientation) {
        return state;
      }
      return {
        ...state,
        boardOrientation: action.orientation,
      };
    }

    case "FLIP_BOARD": {
      return {
        ...state,
        boardOrientation: oppositeColour(state.boardOrientation),
      };
    }

    case "SET_VIEW_PLY": {
      if (action.ply === null) {
        if (state.viewPly === null) {
          return state;
        }
        return {
          ...state,
          viewPly: null,
        };
      }

      const lastPly = state.timeline.length - 1;
      if (action.ply >= lastPly) {
        if (state.viewPly === null) {
          return state;
        }
        return {
          ...state,
          viewPly: null,
        };
      }

      const clampedPly = Math.max(0, Math.floor(action.ply));
      if (clampedPly === state.viewPly) {
        return state;
      }

      return {
        ...state,
        viewPly: clampedPly,
      };
    }

    case "UNDO_TURN": {
      const targetPly = findUndoTargetPly(state.timeline, state.playerColour);
      if (targetPly === null) {
        return state;
      }

      return {
        ...state,
        timeline: state.timeline.slice(0, targetPly + 1),
        viewPly: null,
        termination: null,
        failedRequest: null,
        apiError: null,
      };
    }

    case "RESIGN": {
      if (state.termination !== null) {
        return state;
      }
      return {
        ...state,
        termination: {
          kind: "resignation",
          winner: oppositeColour(state.playerColour),
        },
        failedRequest: null,
        apiError: null,
      };
    }

    case "RECORD_FAILED_REQUEST": {
      if (action.gameId !== undefined && action.gameId !== state.gameId) {
        return state;
      }
      if (state.termination !== null) {
        return state;
      }
      return {
        ...state,
        failedRequest: action.failedRequest,
        apiError: action.failedRequest.message,
      };
    }

    case "CLEAR_FAILED_REQUEST": {
      if (state.failedRequest === null && state.apiError === null) {
        return state;
      }
      return {
        ...state,
        failedRequest: null,
        apiError: null,
      };
    }

    case "RETRY_LAST_REQUEST": {
      if (state.failedRequest === null || state.termination !== null) {
        return state;
      }
      return {
        ...state,
        failedRequest: null,
        apiError: null,
        retryNonce:
          state.failedRequest.kind === "initial"
            ? state.retryNonce + 1
            : state.retryNonce,
      };
    }

    case "SET_API_ERROR": {
      const nextError =
        typeof action.error === "function"
          ? action.error(state.apiError)
          : action.error;
      if (nextError === state.apiError) {
        return state;
      }
      return {
        ...state,
        apiError: nextError,
      };
    }
  }
}

export function selectLatestEntry(
  state: Pick<GameState, "timeline">,
): HistoryEntry {
  return state.timeline[state.timeline.length - 1];
}

export function selectIsViewingHistory(
  state: Pick<GameState, "timeline" | "viewPly">,
): boolean {
  return (
    state.viewPly !== null &&
    state.viewPly >= 0 &&
    state.viewPly < state.timeline.length - 1
  );
}

export function selectDisplayedEntry(
  state: Pick<GameState, "timeline" | "viewPly">,
): HistoryEntry {
  if (selectIsViewingHistory(state) && state.viewPly !== null) {
    return state.timeline[state.viewPly];
  }
  return selectLatestEntry(state);
}

export function selectCurrentGameState(
  state: Pick<GameState, "timeline">,
): UICurrentGameState {
  const latest = selectLatestEntry(state);
  return {
    gameOver: latest.gameOver,
    uciMove: latest.uciMove,
    sanMove: latest.sanMove,
    fen: latest.fen,
    legalMoves: latest.legalMoves ?? {},
  };
}

export function selectGameHistory(
  state: Pick<GameState, "timeline">,
): string[] {
  const moves: string[] = [];
  for (let i = 1; i < state.timeline.length; i++) {
    const san = state.timeline[i].sanMove;
    if (san !== null) {
      moves.push(san);
    }
  }
  return moves;
}

export function selectUndoTargetPly(
  state: Pick<GameState, "timeline" | "playerColour">,
): number | null {
  return findUndoTargetPly(state.timeline, state.playerColour);
}

export function selectCanUndo(
  state: Pick<GameState, "timeline" | "playerColour">,
): boolean {
  return selectUndoTargetPly(state) !== null;
}
