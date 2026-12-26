import React, { useCallback, useMemo, useReducer } from "react";
import type { BotModel } from "../../api/types";
import type { FailedRequest, PlayerColour } from "../types/types";
import { GameSettingsContext } from "./GameSettingsContext";
import {
  createInitialGameState,
  gameStateReducer,
  selectCurrentGameState,
  selectDisplayedEntry,
  selectGameHistory,
  selectIsViewingHistory,
  selectUndoTargetPly,
  type AttachLegalMovesInput,
  type CommitBotMoveInput,
  type CommitPlayerMoveInput,
  type StartNewGameOptions,
} from "./gameState";

export const GameSettingsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(
    gameStateReducer,
    undefined,
    createInitialGameState,
  );

  const startNewGame = useCallback((options?: StartNewGameOptions) => {
    dispatch({ type: "START_NEW_GAME", options });
  }, []);

  const commitPlayerMove = useCallback((move: CommitPlayerMoveInput) => {
    dispatch({ type: "COMMIT_PLAYER_MOVE", move });
  }, []);

  const commitBotMove = useCallback((move: CommitBotMoveInput) => {
    dispatch({ type: "COMMIT_BOT_MOVE", move });
  }, []);

  const attachLegalMoves = useCallback((input: AttachLegalMovesInput) => {
    dispatch({ type: "ATTACH_LEGAL_MOVES", input });
  }, []);

  const setBotModel = useCallback((botModel: BotModel) => {
    dispatch({ type: "SET_BOT_MODEL", botModel });
  }, []);

  const setBoardOrientation = useCallback((orientation: PlayerColour) => {
    dispatch({ type: "SET_BOARD_ORIENTATION", orientation });
  }, []);

  const flipBoard = useCallback(() => {
    dispatch({ type: "FLIP_BOARD" });
  }, []);

  const setViewPly = useCallback((ply: number | null) => {
    dispatch({ type: "SET_VIEW_PLY", ply });
  }, []);

  const undoTurn = useCallback(() => {
    dispatch({ type: "UNDO_TURN" });
  }, []);

  const resign = useCallback(() => {
    dispatch({ type: "RESIGN" });
  }, []);

  const recordFailedRequest = useCallback(
    (failedRequest: FailedRequest, gameId?: number) => {
      dispatch({ type: "RECORD_FAILED_REQUEST", failedRequest, gameId });
    },
    [],
  );

  const clearFailedRequest = useCallback(() => {
    dispatch({ type: "CLEAR_FAILED_REQUEST" });
  }, []);

  const retryFailedRequest = useCallback(() => {
    dispatch({ type: "RETRY_LAST_REQUEST" });
  }, []);

  const setApiError: React.Dispatch<React.SetStateAction<string | null>> =
    useCallback((error) => {
      dispatch({ type: "SET_API_ERROR", error });
    }, []);

  const { timeline, viewPly, playerColour } = state;

  const currentGameState = useMemo(
    () => selectCurrentGameState({ timeline }),
    [timeline],
  );

  const isViewingHistory = useMemo(
    () => selectIsViewingHistory({ timeline, viewPly }),
    [timeline, viewPly],
  );

  const displayedEntry = useMemo(
    () => selectDisplayedEntry({ timeline, viewPly }),
    [timeline, viewPly],
  );

  const gameHistory = useMemo(
    () => selectGameHistory({ timeline }),
    [timeline],
  );

  const undoTargetPly = useMemo(
    () => selectUndoTargetPly({ timeline, playerColour }),
    [timeline, playerColour],
  );

  const canUndo = undoTargetPly !== null;

  return (
    <GameSettingsContext.Provider
      value={{
        gameId: state.gameId,
        initialFen: state.initialFen,
        playerColour: state.playerColour,
        boardOrientation: state.boardOrientation,
        botModel: state.botModel,
        timeline: state.timeline,
        viewPly: state.viewPly,
        termination: state.termination,
        failedRequest: state.failedRequest,
        retryNonce: state.retryNonce,
        apiError: state.apiError,
        currentGameState,
        displayedEntry,
        isViewingHistory,
        gameHistory,
        undoTargetPly,
        canUndo,
        startNewGame,
        commitPlayerMove,
        commitBotMove,
        attachLegalMoves,
        setBotModel,
        setBoardOrientation,
        flipBoard,
        setViewPly,
        undoTurn,
        resign,
        recordFailedRequest,
        clearFailedRequest,
        retryFailedRequest,
        setApiError,
      }}
    >
      {children}
    </GameSettingsContext.Provider>
  );
};
