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
import type {
  AttachLegalMovesInput,
  CommitBotMoveInput,
  CommitPlayerMoveInput,
  StartNewGameOptions,
} from "./gameState";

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
  clearFailedRequest: () => void;
  retryFailedRequest: () => void;
  setApiError: React.Dispatch<React.SetStateAction<string | null>>;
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
