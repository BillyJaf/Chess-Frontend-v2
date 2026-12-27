import type React from "react";
import { createContext, useContext } from "react";
import type { BotModel } from "../../api/types";
import type {
  FailedRequest,
  HistoryEntry,
  LocalTermination,
  PlayerColour,
  UICurrentGameState,
} from "../types/types";
import {
  formatApiError,
  isBackendConnectivityError,
} from "../utils/makeBotMove";
import type {
  AttachLegalMovesInput,
  CommitBotMoveInput,
  CommitPlayerMoveInput,
  StartNewGameOptions,
} from "./gameState";

export type BackendHealthStatus = "checking" | "healthy" | "offline";

export type BackendHealthState =
  | { status: "checking" }
  | { status: "healthy" }
  | { status: "offline"; error: string };

export const INITIAL_BACKEND_HEALTH: BackendHealthState = {
  status: "checking",
};

export function reduceBackendHealthChecking(
  prev: BackendHealthState,
): BackendHealthState {
  return prev.status === "checking" ? prev : { status: "checking" };
}

export function reduceBackendHealthHealthy(
  prev: BackendHealthState,
): BackendHealthState {
  return prev.status === "healthy" ? prev : { status: "healthy" };
}

export function reduceBackendHealthOffline(
  prev: BackendHealthState,
  error: string,
): BackendHealthState {
  const normalizedError =
    error.trim().length > 0 ? error : "Could not reach the chess backend.";
  return prev.status === "offline" && prev.error === normalizedError
    ? prev
    : { status: "offline", error: normalizedError };
}

export function reduceBackendHealthError(
  prev: BackendHealthState,
  err: unknown,
): BackendHealthState {
  if (!isBackendConnectivityError(err)) {
    return prev;
  }
  return reduceBackendHealthOffline(prev, formatApiError(err));
}

export interface GameSettings {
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
  backendHealth: BackendHealthState;

  // Derived selectors:
  currentGameState: UICurrentGameState;
  displayedEntry: HistoryEntry;
  isViewingHistory: boolean;
  gameHistory: string[];
  undoTargetPly: number | null;
  canUndo: boolean;

  // Explicit atomic actions:
  startNewGame: (options?: StartNewGameOptions) => void;
  commitPlayerMove: (move: CommitPlayerMoveInput) => void;
  commitBotMove: (move: CommitBotMoveInput) => void;
  attachLegalMoves: (input: AttachLegalMovesInput) => void;
  setBotModel: (model: BotModel) => void;
  setBoardOrientation: (orientation: PlayerColour) => void;
  flipBoard: () => void;
  setViewPly: (ply: number | null) => void;
  undoTurn: () => void;
  resign: () => void;
  recordFailedRequest: (failedRequest: FailedRequest, gameId?: number) => void;
  retryFailedRequest: () => void;
  setApiError: React.Dispatch<React.SetStateAction<string | null>>;
  setBackendChecking: () => void;
  reportBackendHealthy: () => void;
  reportBackendOffline: (error: string) => void;
  reportBackendError: (err: unknown) => void;
  registerRetryLastRequest: (handler: (() => void) | null) => void;
  triggerRetryLastRequest: () => void;
}

export const GameSettingsContext = createContext<GameSettings | undefined>(
  undefined,
);

export const useGameSettings = () => {
  const context = useContext(GameSettingsContext);
  if (!context) {
    throw new Error("No Context Provided.");
  }
  return context;
};
