import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { HintSuggestion, LegalMoves } from "../types/types";
import { fenStringToVisualFen } from "../utils/helpers";
import { getSideToMoveFromFen } from "../utils/material";
import {
  fetchHintMove,
  loadInitialPosition,
  loadLegalMovesForPosition,
  makeBotMove,
} from "../utils/makeBotMove";
import {
  playChessSound,
  playMoveSound,
  shouldPlayResignationSound,
} from "../utils/sound";
import { useGameSettings } from "./GameSettingsContext";
import {
  createHintCacheKey,
  GameVisualsContext,
  resolveHintToggle,
  type ActiveHintState,
  type VisualPosition,
} from "./GameVisualsContext";
import { useUiPreferences } from "./UiPreferencesContext";

const EMPTY_LEGAL_MOVES: LegalMoves = {};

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
    reportBackendHealthy,
    reportBackendError,
    registerRetryLastRequest,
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

  const visualLegalMoves = useMemo(
    () =>
      !isViewingHistory && termination === null && !botThinking
        ? (displayedEntry.legalMoves ?? EMPTY_LEGAL_MOVES)
        : EMPTY_LEGAL_MOVES,
    [displayedEntry.legalMoves, isViewingHistory, termination, botThinking],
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

  // Hints are always computed by the advanced model independent of opponent
  // difficulty, so botModel changes never invalidate a displayed hint.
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
  const hintCacheRef = useRef<Map<string, HintSuggestion>>(new Map());
  const legalMovesAbortRef = useRef<AbortController | null>(null);
  const latestConfigRef = useRef({ initialFen, playerColour, botModel });
  const soundEnabledRef = useRef(soundEnabled);
  const prevSoundStateRef = useRef({
    gameId,
    timelineLength: timeline.length,
    termination,
  });

  // Keep latest configuration available for gameId / retryNonce effects without
  // re-triggering initial loading when botModel changes mid-game.
  useEffect(() => {
    latestConfigRef.current = { initialFen, playerColour, botModel };
  }, [initialFen, playerColour, botModel]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Trigger synthesised move sound cues strictly from sanMove and gameOver
  // whenever a new move is committed, or play the closing chord on resignation.
  useEffect(() => {
    const prev = prevSoundStateRef.current;
    prevSoundStateRef.current = {
      gameId,
      timelineLength: timeline.length,
      termination,
    };

    if (prev.gameId !== gameId) {
      return;
    }

    if (
      shouldPlayResignationSound(
        prev.termination,
        termination,
        soundEnabledRef.current,
      )
    ) {
      playChessSound("gameOver");
      return;
    }

    if (timeline.length > prev.timelineLength) {
      const latest = timeline[timeline.length - 1];
      if (soundEnabledRef.current && latest) {
        playMoveSound(latest.sanMove, latest.gameOver);
      }
    }
  }, [gameId, timeline, termination]);

  const requestLegalMovesForPly = useCallback(
    (targetPly: number, targetFen: string) => {
      legalMovesAbortRef.current?.abort();
      const controller = new AbortController();
      legalMovesAbortRef.current = controller;
      const activeGameId = gameId;

      void loadLegalMovesForPosition(
        targetFen,
        (legalMoves, gameOver) => {
          reportBackendHealthy();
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
        reportBackendError,
      ).finally(() => {
        if (legalMovesAbortRef.current === controller) {
          legalMovesAbortRef.current = null;
        }
      });
    },
    [
      gameId,
      attachLegalMoves,
      recordFailedRequest,
      reportBackendHealthy,
      reportBackendError,
    ],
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
          reportBackendHealthy();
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
        reportBackendError,
      ).finally(() => {
        if (botAbortRef.current === controller) {
          botAbortRef.current = null;
        }
        if (!controller.signal.aborted) {
          setBotThinking(false);
        }
      });
    },
    [
      botModel,
      gameId,
      commitBotMove,
      recordFailedRequest,
      reportBackendHealthy,
      reportBackendError,
    ],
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

  const retryLastRequestRef = useRef(retryLastRequest);
  useEffect(() => {
    retryLastRequestRef.current = retryLastRequest;
  }, [retryLastRequest]);

  useEffect(() => {
    registerRetryLastRequest(() => {
      retryLastRequestRef.current();
    });
    return () => {
      registerRetryLastRequest(null);
    };
  }, [registerRetryLastRequest]);

  const clearHint = useCallback(() => {
    hintAbortRef.current?.abort();
    hintAbortRef.current = null;
    setHintLoading(false);
    setHintState(null);
  }, []);

  const toggleHint = useCallback(() => {
    const targetPly = liveEntry.ply;
    const targetFen = liveEntry.fen;
    const target = {
      gameId,
      ply: targetPly,
      fen: targetFen,
    };

    const decision = resolveHintToggle({
      activeHint,
      canRequestHint,
      hintLoading,
      target,
      cache: hintCacheRef.current,
    });

    if (decision.action === "noop") {
      return;
    }

    if (decision.action === "cancel") {
      clearHint();
      return;
    }

    if (decision.action === "hide") {
      setHintState(null);
      return;
    }

    if (decision.action === "show_cached") {
      setHintState(decision.hint);
      return;
    }

    hintAbortRef.current?.abort();
    const controller = new AbortController();
    hintAbortRef.current = controller;
    const activeGameId = gameId;
    const cacheKey = createHintCacheKey(target);
    setHintLoading(true);

    void fetchHintMove(
      targetFen,
      (suggestion) => {
        reportBackendHealthy();
        hintCacheRef.current.set(cacheKey, suggestion);
        setHintState({
          gameId: activeGameId,
          ply: targetPly,
          fen: targetFen,
          uciMove: suggestion.uciMove,
          sanMove: suggestion.sanMove,
        });
      },
      (errorMessage) => {
        setApiError(errorMessage);
      },
      controller.signal,
      reportBackendError,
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
    gameId,
    clearHint,
    setApiError,
    reportBackendHealthy,
    reportBackendError,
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
    hintCacheRef.current.clear();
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
        reportBackendHealthy();
        attachLegalMoves({
          ply: 0,
          legalMoves,
          gameOver,
          gameId,
          expectedFen: targetFen,
        });
      },
      onBotMove: (uiCurrentGameState) => {
        reportBackendHealthy();
        commitBotMove({
          ...uiCurrentGameState,
          gameId,
          expectedFen: targetFen,
        });
      },
      onError: (failed) => {
        recordFailedRequest(failed, gameId);
      },
      onApiError: reportBackendError,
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
    reportBackendHealthy,
    reportBackendError,
  ]);

  // Abort any in-flight hint and clear active hint arrow when moving, undoing,
  // switching to history view, ending the game, or resetting. Opponent botModel
  // is intentionally omitted because hints always query the advanced model.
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
    setSelectedSquareState(null);
    setVisualPromotionMove(null);
  }, [
    displayedEntry,
    boardOrientation,
    isViewingHistory,
    termination,
    botThinking,
  ]);

  // Abort any in-flight requests and clear transient states when the game terminates.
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
  }, [termination]);

  // Cancel any in-flight requests on unmount.
  useEffect(() => {
    const hintCache = hintCacheRef.current;
    return () => {
      botAbortRef.current?.abort();
      initialAbortRef.current?.abort();
      hintAbortRef.current?.abort();
      legalMovesAbortRef.current?.abort();
      hintCache.clear();
    };
  }, []);

  const value = useMemo<VisualPosition>(
    () => ({
      visualFEN,
      setVisualFEN,
      visualLegalMoves,
      selectedSquare,
      setSelectedSquare,
      visualPromotionMove,
      setVisualPromotionMove,
      requestBotMove,
      retryLastRequest,
      botThinking,
      hintMove,
      hintSan,
      hintLoading,
      canRequestHint,
      toggleHint,
      clearHint,
      undoMove,
      resignGame,
    }),
    [
      visualFEN,
      setVisualFEN,
      visualLegalMoves,
      selectedSquare,
      setSelectedSquare,
      visualPromotionMove,
      requestBotMove,
      retryLastRequest,
      botThinking,
      hintMove,
      hintSan,
      hintLoading,
      canRequestHint,
      toggleHint,
      clearHint,
      undoMove,
      resignGame,
    ],
  );

  return (
    <GameVisualsContext.Provider value={value}>
      {children}
    </GameVisualsContext.Provider>
  );
};
