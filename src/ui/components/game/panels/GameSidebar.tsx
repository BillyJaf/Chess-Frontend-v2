import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  Crown,
  Handshake,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  Undo2,
} from "lucide-react";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { isCheckSan } from "../../../utils/boardHighlights";
import { getSideToMoveFromFen } from "../../../utils/material";
import {
  buildMoveRows,
  FIFTY_MOVE_WARNING_HALFMOVES,
  formatHistoryBannerLabel,
  formatHistoryBannerParts,
  formatTerminationSummary,
  getHalfmoveClockFromFen,
} from "../../../utils/moveNotation";
import GameActionsBar from "./GameActionsBar";
import MoveList from "./MoveList";
import styles from "./GameSidebar.module.css";

export interface GameSidebarProps {
  onOpenNewGame?: () => void;
}

const COMPACT_MOVE_LIST_QUERY = "(max-width: 520px)";

function getMatchesCompactViewport(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(COMPACT_MOVE_LIST_QUERY).matches;
}

const GameSidebar: React.FC<GameSidebarProps> = ({ onOpenNewGame }) => {
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(
    getMatchesCompactViewport,
  );
  const [isMoveListExpanded, setIsMoveListExpanded] = useState<boolean>(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const mediaQuery = window.matchMedia(COMPACT_MOVE_LIST_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsCompactViewport(event.matches);
      if (!event.matches) {
        setIsMoveListExpanded(false);
      }
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleChange);
      return () => {
        mediaQuery.removeEventListener("change", handleChange);
      };
    }
    mediaQuery.addListener(handleChange);
    return () => {
      mediaQuery.removeListener(handleChange);
    };
  }, []);
  const {
    initialFen,
    playerColour,
    botModel,
    timeline,
    displayedEntry,
    currentGameState,
    isViewingHistory,
    termination,
    failedRequest,
    canUndo,
    setViewPly,
    startNewGame,
  } = useGameSettings();
  const { botThinking, retryLastRequest, undoMove } = useGameVisuals();

  const moveRows = useMemo(
    () => buildMoveRows(timeline, initialFen),
    [timeline, initialFen],
  );

  const totalPlies = timeline.length - 1;
  const activePly = displayedEntry.ply;
  const canStepBack = activePly > 0;
  const canStepForward = activePly < totalPlies;

  const historyBanner = useMemo(
    () =>
      isViewingHistory
        ? formatHistoryBannerParts(moveRows, activePly, totalPlies)
        : null,
    [isViewingHistory, moveRows, activePly, totalPlies],
  );
  const historyBannerFullLabel = useMemo(
    () =>
      isViewingHistory
        ? formatHistoryBannerLabel(moveRows, activePly, totalPlies)
        : "",
    [isViewingHistory, moveRows, activePly, totalPlies],
  );

  const liveEntry = timeline[timeline.length - 1];
  const liveSideToMove =
    getSideToMoveFromFen(currentGameState.fen) ?? playerColour;
  const isLiveCheck =
    termination === null && isCheckSan(currentGameState.sanMove);
  const liveHalfmoveClock = getHalfmoveClockFromFen(currentGameState.fen);
  const showFiftyMoveWarning =
    termination === null &&
    failedRequest === null &&
    liveHalfmoveClock >= FIFTY_MOVE_WARNING_HALFMOVES;
  const fiftyMovePliesLeft = Math.max(0, 100 - liveHalfmoveClock);
  const isLoadingLegalMoves =
    termination === null &&
    failedRequest === null &&
    !botThinking &&
    liveEntry?.legalMoves === undefined &&
    liveSideToMove === playerColour;

  const terminationSummary = useMemo(
    () =>
      termination !== null
        ? formatTerminationSummary(termination, playerColour)
        : null,
    [termination, playerColour],
  );

  const handleRematch = () => {
    startNewGame({
      initialFen,
      playerColour,
      botModel,
    });
  };

  let turnLabel: string;
  let dotClass: string;
  let dotState: "pulsing" | "player" | "bot";
  if (botThinking) {
    turnLabel = "Bot Thinking…";
    dotClass = styles.statusDotThinking;
    dotState = "pulsing";
  } else if (isLoadingLegalMoves) {
    turnLabel = "Loading position…";
    dotClass = styles.statusDotThinking;
    dotState = "pulsing";
  } else if (liveSideToMove === playerColour) {
    turnLabel = `Your Turn · ${playerColour}`;
    dotClass = styles.statusDotPlayer;
    dotState = "player";
  } else {
    turnLabel = `Bot's Turn · ${liveSideToMove}`;
    dotClass = styles.statusDotBot;
    dotState = "bot";
  }

  let gameOverToneClass = styles.gameOverDraw;
  if (terminationSummary?.outcome === "win") {
    gameOverToneClass = styles.gameOverWin;
  } else if (terminationSummary?.outcome === "loss") {
    gameOverToneClass = styles.gameOverLoss;
  }

  return (
    <div className={styles.panel}>
      <div className={styles.statusSection}>
        {terminationSummary !== null ? (
          <div
            className={`${styles.gameOverBanner} ${gameOverToneClass}`}
            data-status-banner="game-over"
            data-outcome={terminationSummary.outcome}
            role="status"
            aria-live="polite"
          >
            <div className={styles.gameOverHeader}>
              <span className={styles.gameOverIcon} aria-hidden="true">
                {terminationSummary.outcome === "draw" ? (
                  <Handshake size={15} strokeWidth={1.85} />
                ) : (
                  <Crown size={15} strokeWidth={1.85} />
                )}
              </span>
              <span className={styles.gameOverSummary}>
                {terminationSummary.summary}
              </span>
            </div>
            <div className={styles.gameOverActions}>
              <button
                type="button"
                className={styles.rematchButton}
                onClick={handleRematch}
                data-action="rematch"
              >
                <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                <span>Rematch</span>
              </button>
              <button
                type="button"
                className={styles.newGameInlineButton}
                onClick={() => onOpenNewGame?.()}
                data-action="new-game"
              >
                <Plus size={14} strokeWidth={2} aria-hidden="true" />
                <span>New Game</span>
              </button>
            </div>
          </div>
        ) : failedRequest !== null ? (
          <div
            className={styles.errorBanner}
            data-status-banner="error"
            data-error-kind={failedRequest.kind}
            role="alert"
          >
            <div className={styles.errorHeader}>
              <div className={styles.errorHeading}>
                <CircleAlert
                  size={15}
                  strokeWidth={2}
                  className={styles.errorIcon}
                  aria-hidden="true"
                />
                <span className={styles.errorTitle}>
                  {failedRequest.kind === "bot_move"
                    ? "Bot Move Failed"
                    : "Engine Request Failed"}
                </span>
              </div>
            </div>
            <p className={styles.errorMessage}>{failedRequest.message}</p>
            <div className={styles.errorActions}>
              <button
                type="button"
                className={styles.retryButton}
                onClick={retryLastRequest}
                data-action="retry-request"
              >
                <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                <span>Retry</span>
              </button>
              {failedRequest.kind === "bot_move" && canUndo && (
                <button
                  type="button"
                  className={styles.undoMoveButton}
                  onClick={undoMove}
                  data-action="undo-failed-move"
                >
                  <Undo2 size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Undo Move</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className={styles.ongoingBanner} data-status-banner="ongoing">
            <div className={styles.ongoingMainRow}>
              <div className={styles.turnIndicator}>
                <span
                  className={`${styles.statusDot} ${dotClass}`}
                  data-status-dot={dotState}
                  aria-hidden="true"
                />
                <span
                  className={styles.statusTitle}
                  role="status"
                  aria-live="polite"
                >
                  {turnLabel}
                </span>
              </div>
              {isLiveCheck && (
                <span className={styles.checkBadge} data-check-badge="true">
                  Check!
                </span>
              )}
            </div>
            {showFiftyMoveWarning && (
              <div
                className={styles.fiftyMoveNotice}
                data-fifty-move-warning="true"
                title={`${fiftyMovePliesLeft} ${
                  fiftyMovePliesLeft === 1 ? "ply" : "plies"
                } without pawn move or capture until automatic draw`}
              >
                <Clock size={12} strokeWidth={2} aria-hidden="true" />
                <span>50-move rule · {liveHalfmoveClock}/100 plies</span>
                <span className={styles.fiftyMoveRemaining}>
                  {fiftyMovePliesLeft} left
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <MoveList
        rows={moveRows}
        activePly={activePly}
        isViewingHistory={isViewingHistory}
        totalPlies={totalPlies}
        onSelectPly={setViewPly}
        isCompactViewport={isCompactViewport}
        isExpanded={isMoveListExpanded}
        onToggleExpand={() => setIsMoveListExpanded((prev) => !prev)}
      />

      {historyBanner !== null && (
        <div
          className={styles.historyBanner}
          data-history-banner="true"
          role="status"
          aria-live="polite"
        >
          <span
            className={styles.historyBannerText}
            title={historyBannerFullLabel}
          >
            {historyBanner.moveLabel}
          </span>
          <span className={styles.historyBannerPly} data-history-ply="true">
            {historyBanner.plyLabel}
          </span>
          <button
            type="button"
            className={styles.backToLiveButton}
            onClick={() => setViewPly(null)}
            data-action="back-to-live"
          >
            Back to Live
          </button>
        </div>
      )}

      <div
        className={styles.transportBar}
        role="toolbar"
        aria-label="Move replay controls"
      >
        <button
          type="button"
          className={styles.transportButton}
          disabled={!canStepBack}
          onClick={() => setViewPly(0)}
          aria-label="First position"
          title="First position"
          data-replay="first"
        >
          <SkipBack size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.transportButton}
          disabled={!canStepBack}
          onClick={() => setViewPly(activePly - 1)}
          aria-label="Previous move"
          title="Previous move"
          data-replay="prev"
        >
          <ChevronLeft size={17} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.transportButton}
          disabled={!canStepForward}
          onClick={() => setViewPly(activePly + 1)}
          aria-label="Next move"
          title="Next move"
          data-replay="next"
        >
          <ChevronRight size={17} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.transportButton}
          disabled={!canStepForward}
          onClick={() => setViewPly(null)}
          aria-label="Latest move"
          title="Jump to live position"
          data-replay="last"
        >
          <SkipForward size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      <GameActionsBar />
    </div>
  );
};

export default GameSidebar;
