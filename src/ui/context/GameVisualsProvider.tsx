import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { BotModel, GameOver } from "../../api/types";
import type { LegalMoves } from "../types/types";
import { fenStringToVisualFen } from "../utils/helpers";
import { getSideToMoveFromFen } from "../utils/material";
import {
  fetchHintMove,
  loadInitialPosition,
  loadLegalMovesForPosition,
  makeBotMove,
} from "../utils/makeBotMove";
import { playMoveSound } from "../utils/sound";
import { useGameSettings } from "./GameSettingsContext";
import { GameVisualsContext } from "./GameVisualsContext";
import { useUiPreferences } from "./UiPreferencesContext";

const EMPTY_LEGAL_MOVES: LegalMoves = {};

interface ActiveHintState {
  gameId: number;
  ply: number;
  fen: string;
  botModel: BotModel;
  uciMove: string;
  sanMove: string;
}

export const GameVisualsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    gameId,
    initialFen,
    playerColour,
    boardOrientation,
    botModel,
    timeline,
    displayedEntry,
    isViewingHistory,
    termination,
    failedRequest,
    retryNonce,
    undoTargetPly,
    commitBotMove,
    attachLegalMoves,
    undoTurn,
    resign,
    recordFailedRequest,
    retryFailedRequest,
    setApiError,
  } = useGameSettings();
  const { soundEnabled } = useUiPreferences();

  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [hintState, setHintState] = useState<ActiveHintState | null>(null);
  const [selectedSquareState, setSelectedSquareState] = useState<string | null>(
    null,
  );
  const [visualPromotionMove, setVisualPromotionMove] = useState<string | null>(
    null,
  );
  const [visualGameOver, setVisualGameOver] = useState<GameOver | null>(
    termination?.kind === "backend" ? termination.result : null,
  );

  const liveEntry = timeline[timeline.length - 1];

  // Derive board visuals synchronously from displayedEntry so glide animations
  // never observe a 1-frame mismatch between displayedEntry and visualFEN.
  const baseVisualFEN = useMemo(
    () => fenStringToVisualFen(displayedEntry.fen, boardOrientation),
    [displayedEntry.fen, boardOrientation],
  );
  const [visualFenOverride, setVisualFenOverride] = useState<{
    base: string;
    value: string;
  } | null>(null);

  const visualFEN =
    visualFenOverride !== null && visualFenOverride.base === baseVisualFEN
      ? visualFenOverride.value
      : baseVisualFEN;

  const setVisualFEN = useCallback(
    (nextFen: string) => {
      if (nextFen === baseVisualFEN) {
        setVisualFenOverride(null);
      } else {
        setVisualFenOverride({ base: baseVisualFEN, value: nextFen });
      }
    },
    [baseVisualFEN],
  );

  const baseLegalMoves = useMemo(
    () =>
      !isViewingHistory && termination === null && !botThinking
        ? (displayedEntry.legalMoves ?? EMPTY_LEGAL_MOVES)
        : EMPTY_LEGAL_MOVES,
    [displayedEntry.legalMoves, isViewingHistory, termination, botThinking],
  );
  const [legalMovesOverride, setLegalMovesOverride] = useState<{
    base: LegalMoves;
    value: LegalMoves;
  } | null>(null);

  const visualLegalMoves =
    legalMovesOverride !== null && legalMovesOverride.base === baseLegalMoves
      ? legalMovesOverride.value
      : baseLegalMoves;

  const setVisualLegalMoves = useCallback(
    (nextLegalMoves: LegalMoves) => {
      setLegalMovesOverride({ base: baseLegalMoves, value: nextLegalMoves });
    },
    [baseLegalMoves],
  );

  const isSelectionLocked =
    botThinking ||
    termination !== null ||
    isViewingHistory ||
    visualPromotionMove !== null;

  const selectedSquare =
    !isSelectionLocked &&
    selectedSquareState !== null &&
    (visualLegalMoves[selectedSquareState]?.length ?? 0) > 0
      ? selectedSquareState
      : null;

  const setSelectedSquare = useCallback((square: string | null) => {
    setSelectedSquareState(square);
  }, []);

  const activeHint =
    hintState !== null &&
    hintState.gameId === gameId &&
    hintState.ply === displayedEntry.ply &&
    hintState.fen === displayedEntry.fen &&
    !isViewingHistory &&
    termination === null &&
    !botThinking
      ? hintState
      : null;

  const hintMove = activeHint?.uciMove ?? null;
  const hintSan = activeHint?.sanMove ?? null;

  const liveLegalMoves = liveEntry.legalMoves ?? EMPTY_LEGAL_MOVES;
  const canRequestHint =
    termination === null &&
    !isViewingHistory &&
    !botThinking &&
    failedRequest === null &&
    visualPromotionMove === null &&
    getSideToMoveFromFen(liveEntry.fen) === playerColour &&
    Object.keys(liveLegalMoves).length > 0;

  const botAbortRef = useRef<AbortController | null>(null);
  const initialAbortRef = useRef<AbortController | null>(null);
  const hintAbortRef = useRef<AbortController | null>(null);
  const legalMovesAbortRef = useRef<AbortController | null>(null);
  const latestConfigRef = useRef({ initialFen, playerColour, botModel });
  const soundEnabledRef = useRef(soundEnabled);
  const prevSoundStateRef = useRef({
    gameId,
    timelineLength: timeline.length,
  });

  // Keep latest configuration available for gameId / retryNonce effects without
  // re-triggering initial loading when botModel changes mid-game.
  useEffect(() => {
    latestConfigRef.current = { initialFen, playerColour, botModel };
  }, [initialFen, playerColour, botModel]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Trigger synthesized move sound cues strictly from sanMove and gameOver
  // whenever a new move is committed within the active game.
  useEffect(() => {
    const prev = prevSoundStateRef.current;
    prevSoundStateRef.current = {
      gameId,
      timelineLength: timeline.length,
    };

    if (prev.gameId !== gameId) {
      return;
    }

    if (timeline.length > prev.timelineLength) {
      const latest = timeline[timeline.length - 1];
      if (soundEnabledRef.current && latest) {
        playMoveSound(latest.sanMove, latest.gameOver);
      }
    }
  }, [gameId, timeline]);

  const requestLegalMovesForPly = useCallback(
    (targetPly: number, targetFen: string) => {
      legalMovesAbortRef.current?.abort();
      const controller = new AbortController();
      legalMovesAbortRef.current = controller;
      const activeGameId = gameId;

      void loadLegalMovesForPosition(
        targetFen,
        (legalMoves, gameOver) => {
          attachLegalMoves({
            ply: targetPly,
            legalMoves,
            gameOver,
            gameId: activeGameId,
            expectedFen: targetFen,
          });
        },
        (failed) => {
          recordFailedRequest(failed, activeGameId);
        },
        controller.signal,
      ).finally(() => {
        if (legalMovesAbortRef.current === controller) {
          legalMovesAbortRef.current = null;
        }
      });
    },
    [gameId, attachLegalMoves, recordFailedRequest],
  );

  const requestBotMove = useCallback(
    (targetFen: string) => {
      hintAbortRef.current?.abort();
      hintAbortRef.current = null;
      setHintLoading(false);
      setHintState(null);

      legalMovesAbortRef.current?.abort();
      legalMovesAbortRef.current = null;

      botAbortRef.current?.abort();
      const controller = new AbortController();
      botAbortRef.current = controller;
      const activeGameId = gameId;
      setBotThinking(true);
      void makeBotMove(
        targetFen,
        botModel,
        (uiCurrentGameState) => {
          commitBotMove({
            ...uiCurrentGameState,
            gameId: activeGameId,
            expectedFen: targetFen,
          });
        },
        (failed) => {
          recordFailedRequest(failed, activeGameId);
        },
        controller.signal,
      ).finally(() => {
        if (botAbortRef.current === controller) {
          botAbortRef.current = null;
        }
        if (!controller.signal.aborted) {
          setBotThinking(false);
        }
      });
    },
    [botModel, gameId, commitBotMove, recordFailedRequest],
  );

  const retryLastRequest = useCallback(() => {
    if (!failedRequest || termination !== null) {
      return;
    }
    const { kind, fen: retryFen } = failedRequest;
    retryFailedRequest();
    if (kind === "bot_move") {
      requestBotMove(retryFen);
    } else if (kind === "legal_moves") {
      requestLegalMovesForPly(liveEntry.ply, retryFen);
    }
  }, [
    failedRequest,
    termination,
    retryFailedRequest,
    requestBotMove,
    requestLegalMovesForPly,
    liveEntry.ply,
  ]);

  const clearHint = useCallback(() => {
    hintAbortRef.current?.abort();
    hintAbortRef.current = null;
    setHintLoading(false);
    setHintState(null);
  }, []);

  const requestHint = useCallback(() => {
    if (!canRequestHint || hintLoading) {
      return;
    }

    const targetPly = liveEntry.ply;
    const targetFen = liveEntry.fen;

    if (
      activeHint !== null &&
      activeHint.botModel === botModel &&
      activeHint.ply === targetPly &&
      activeHint.fen === targetFen
    ) {
      return;
    }

    hintAbortRef.current?.abort();
    const controller = new AbortController();
    hintAbortRef.current = controller;
    const activeGameId = gameId;
    const activeModel = botModel;
    setHintLoading(true);

    void fetchHintMove(
      targetFen,
      activeModel,
      (suggestion) => {
        setHintState({
          gameId: activeGameId,
          ply: targetPly,
          fen: targetFen,
          botModel: activeModel,
          uciMove: suggestion.uciMove,
          sanMove: suggestion.sanMove,
        });
      },
      (errorMessage) => {
        setApiError(errorMessage);
      },
      controller.signal,
    ).finally(() => {
      if (hintAbortRef.current === controller) {
        hintAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setHintLoading(false);
      }
    });
  }, [
    canRequestHint,
    hintLoading,
    liveEntry.ply,
    liveEntry.fen,
    activeHint,
    botModel,
    gameId,
    setApiError,
  ]);

  const undoMove = useCallback(() => {
    if (undoTargetPly === null) {
      return;
    }
    const targetEntry = timeline[undoTargetPly];
    if (!targetEntry) {
      return;
    }

    botAbortRef.current?.abort();
    botAbortRef.current = null;
    setBotThinking(false);

    hintAbortRef.current?.abort();
    hintAbortRef.current = null;
    setHintLoading(false);
    setHintState(null);

    legalMovesAbortRef.current?.abort();
    legalMovesAbortRef.current = null;

    undoTurn();

    const hasCachedLegalMoves =
      targetEntry.legalMoves !== undefined &&
      (targetEntry.gameOver !== null ||
        Object.keys(targetEntry.legalMoves).length > 0);

    if (!hasCachedLegalMoves) {
      requestLegalMovesForPly(undoTargetPly, targetEntry.fen);
    }
  }, [undoTargetPly, timeline, undoTurn, requestLegalMovesForPly]);

  const resignGame = useCallback(() => {
    if (termination !== null) {
      return;
    }

    botAbortRef.current?.abort();
    botAbortRef.current = null;
    initialAbortRef.current?.abort();
    initialAbortRef.current = null;
    hintAbortRef.current?.abort();
    hintAbortRef.current = null;
    legalMovesAbortRef.current?.abort();
    legalMovesAbortRef.current = null;

    setBotThinking(false);
    setHintLoading(false);
    setHintState(null);

    resign();
  }, [termination, resign]);

  // Load initial legal moves or bot's opening move whenever a new game starts
  // (gameId increments) or an initial-load failure is retried (retryNonce increments).
  useEffect(() => {
    botAbortRef.current?.abort();
    botAbortRef.current = null;
    initialAbortRef.current?.abort();
    hintAbortRef.current?.abort();
    hintAbortRef.current = null;
    legalMovesAbortRef.current?.abort();
    legalMovesAbortRef.current = null;
    setBotThinking(false);
    setHintLoading(false);
    setHintState(null);

    const controller = new AbortController();
    initialAbortRef.current = controller;

    const {
      initialFen: targetFen,
      playerColour: targetPlayerColour,
      botModel: targetBotModel,
    } = latestConfigRef.current;

    void loadInitialPosition({
      fen: targetFen,
      playerColour: targetPlayerColour,
      botModel: targetBotModel,
      onLegalMoves: (legalMoves, gameOver) => {
        attachLegalMoves({
          ply: 0,
          legalMoves,
          gameOver,
          gameId,
          expectedFen: targetFen,
        });
      },
      onBotMove: (uiCurrentGameState) => {
        commitBotMove({
          ...uiCurrentGameState,
          gameId,
          expectedFen: targetFen,
        });
      },
      onError: (failed) => {
        recordFailedRequest(failed, gameId);
      },
      onBotThinkingChange: setBotThinking,
      signal: controller.signal,
    });

    return () => {
      controller.abort();
      if (initialAbortRef.current === controller) {
        initialAbortRef.current = null;
      }
    };
  }, [
    gameId,
    retryNonce,
    attachLegalMoves,
    commitBotMove,
    recordFailedRequest,
  ]);

  // Abort any in-flight hint and clear active hint arrow when moving, undoing,
  // switching to history view, ending the game, or resetting.
  useEffect(() => {
    hintAbortRef.current?.abort();
    hintAbortRef.current = null;
    setHintLoading(false);
    setHintState(null);
  }, [
    gameId,
    liveEntry.ply,
    liveEntry.fen,
    isViewingHistory,
    termination,
    botThinking,
  ]);

  // Clear transient selection/promotion/override states whenever the displayed
  // position, orientation, history mode, termination, or botThinking changes.
  useEffect(() => {
    setVisualFenOverride(null);
    setLegalMovesOverride(null);
    setSelectedSquareState(null);
    setVisualPromotionMove(null);
  }, [
    displayedEntry,
    boardOrientation,
    isViewingHistory,
    termination,
    botThinking,
  ]);

  // Sync game over modal visibility when a game starts or terminates,
  // and abort any in-flight requests if the game terminates locally.
  useEffect(() => {
    if (termination !== null) {
      botAbortRef.current?.abort();
      botAbortRef.current = null;
      initialAbortRef.current?.abort();
      initialAbortRef.current = null;
      hintAbortRef.current?.abort();
      hintAbortRef.current = null;
      legalMovesAbortRef.current?.abort();
      legalMovesAbortRef.current = null;
      setBotThinking(false);
      setHintLoading(false);
      setHintState(null);
    }
    setVisualGameOver(
      termination?.kind === "backend" ? termination.result : null,
    );
  }, [gameId, termination]);

  // Cancel any in-flight requests on unmount.
  useEffect(() => {
    return () => {
      botAbortRef.current?.abort();
      initialAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      legalMovesAbortRef.current?.abort();
    };
  }, []);

  return (
    <GameVisualsContext.Provider
      value={{
        visualFEN,
        setVisualFEN,
        visualLegalMoves,
        setVisualLegalMoves,
        selectedSquare,
        setSelectedSquare,
        visualPromotionMove,
        setVisualPromotionMove,
        visualGameOver,
        setVisualGameOver,
        requestBotMove,
        retryLastRequest,
        botThinking,
        hintMove,
        hintSan,
        hintLoading,
        canRequestHint,
        requestHint,
        clearHint,
        undoMove,
        resignGame,
      }}
    >
      {children}
    </GameVisualsContext.Provider>
  );
};
