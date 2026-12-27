import React, {
  useCallback,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { BotModel } from "../../api/types";
import type { FailedRequest, PlayerColour } from "../types/types";
import {
  GameSettingsContext,
  INITIAL_BACKEND_HEALTH,
  reduceBackendHealthChecking,
  reduceBackendHealthError,
  reduceBackendHealthHealthy,
  reduceBackendHealthOffline,
  type BackendHealthState,
  type GameSettings,
} from "./GameSettingsContext";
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
  const [backendHealth, setBackendHealth] = useState<BackendHealthState>(
    INITIAL_BACKEND_HEALTH,
  );
  const retryLastRequestRef = useRef<(() => void) | null>(null);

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

  const retryFailedRequest = useCallback(() => {
    dispatch({ type: "RETRY_LAST_REQUEST" });
  }, []);

  const setApiError: React.Dispatch<React.SetStateAction<string | null>> =
    useCallback((error) => {
      dispatch({ type: "SET_API_ERROR", error });
    }, []);

  const setBackendChecking = useCallback(() => {
    setBackendHealth(reduceBackendHealthChecking);
  }, []);

  const reportBackendHealthy = useCallback(() => {
    setBackendHealth(reduceBackendHealthHealthy);
  }, []);

  const reportBackendOffline = useCallback((error: string) => {
    setBackendHealth((prev) => reduceBackendHealthOffline(prev, error));
  }, []);

  const reportBackendError = useCallback((err: unknown) => {
    setBackendHealth((prev) => reduceBackendHealthError(prev, err));
  }, []);

  const registerRetryLastRequest = useCallback(
    (handler: (() => void) | null) => {
      retryLastRequestRef.current = handler;
    },
    [],
  );

  const triggerRetryLastRequest = useCallback(() => {
    retryLastRequestRef.current?.();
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

  const value = useMemo<GameSettings>(
    () => ({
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
      backendHealth,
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
      retryFailedRequest,
      setApiError,
      setBackendChecking,
      reportBackendHealthy,
      reportBackendOffline,
      reportBackendError,
      registerRetryLastRequest,
      triggerRetryLastRequest,
    }),
    [
      state.gameId,
      state.initialFen,
      state.playerColour,
      state.boardOrientation,
      state.botModel,
      state.timeline,
      state.viewPly,
      state.termination,
      state.failedRequest,
      state.retryNonce,
      state.apiError,
      backendHealth,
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
      retryFailedRequest,
      setApiError,
      setBackendChecking,
      reportBackendHealthy,
      reportBackendOffline,
      reportBackendError,
      registerRetryLastRequest,
      triggerRetryLastRequest,
    ],
  );

  return (
    <GameSettingsContext.Provider value={value}>
      {children}
    </GameSettingsContext.Provider>
  );
};
