import { Alert, IconButton, Snackbar } from "@mui/material";
import { CircleAlert, X } from "lucide-react";
import Board from "./board/Board";
import PlayerStrip from "./board/PlayerStrip";
import GameOverModal from "./gameOver/GameOverModal";
import styles from "./Game.module.css";
import GameSidebar from "./panels/GameSidebar";
import { useGameSettings } from "../../context/GameSettingsContext";
import { useGameVisuals } from "../../context/GameVisualsContext";
import { oppositeColour } from "../../context/gameState";
import { useChessShortcuts } from "../../hooks/useChessShortcuts";

export interface GameProps {
  onOpenNewGame?: () => void;
  onOpenShortcuts?: () => void;
}

const Game: React.FC<GameProps> = ({ onOpenNewGame, onOpenShortcuts }) => {
  const {
    apiError,
    failedRequest,
    setApiError,
    boardOrientation,
    timeline,
    displayedEntry,
    canUndo,
    flipBoard,
    setViewPly,
  } = useGameSettings();
  const {
    selectedSquare,
    setSelectedSquare,
    hintMove,
    hintLoading,
    canRequestHint,
    requestHint,
    clearHint,
    undoMove,
  } = useGameVisuals();

  const totalPlies = timeline.length - 1;
  const activePly = displayedEntry.ply;

  useChessShortcuts({
    onReplayPrev: () => {
      if (activePly > 0) {
        setViewPly(activePly - 1);
      }
    },
    onReplayNext: () => {
      if (activePly < totalPlies) {
        setViewPly(activePly + 1 >= totalPlies ? null : activePly + 1);
      }
    },
    onReplayFirst: () => {
      if (activePly > 0) {
        setViewPly(0);
      }
    },
    onReplayLast: () => {
      if (activePly < totalPlies) {
        setViewPly(null);
      }
    },
    onFlip: () => {
      flipBoard();
    },
    onUndo: () => {
      if (canUndo) {
        undoMove();
      }
    },
    onHint: () => {
      if (canRequestHint && !hintLoading) {
        requestHint();
      }
    },
    onNewGame: () => {
      onOpenNewGame?.();
    },
    onOpenShortcuts: () => {
      onOpenShortcuts?.();
    },
    onEscape: () => {
      if (selectedSquare !== null) {
        setSelectedSquare(null);
      }
      if (hintMove !== null) {
        clearHint();
      }
    },
  });

  const topColour = oppositeColour(boardOrientation);
  const bottomColour = boardOrientation;

  return (
    <>
      <GameOverModal />
      <main className={styles.workspace}>
        <div className={styles.stage}>
          <section className={styles.boardColumn} aria-label="Chessboard">
            <PlayerStrip key={topColour} colour={topColour} placement="top" />
            <Board key="board" />
            <PlayerStrip
              key={bottomColour}
              colour={bottomColour}
              placement="bottom"
            />
          </section>
          <aside className={styles.sidebar} aria-label="Game status and moves">
            <GameSidebar />
          </aside>
        </div>
      </main>
      <Snackbar
        open={apiError !== null && failedRequest === null}
        onClose={() => setApiError(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="error"
          onClose={() => setApiError(null)}
          icon={<CircleAlert size={18} strokeWidth={1.75} aria-hidden="true" />}
          action={
            <IconButton
              size="small"
              aria-label="Close"
              onClick={() => setApiError(null)}
              sx={{
                color: "var(--danger-text)",
                borderRadius: "var(--radius-sm)",
                p: 0.5,
                "&:hover": {
                  color: "var(--danger-text-strong)",
                  bgcolor: "var(--danger-soft-hover)",
                },
              }}
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          }
          sx={{
            alignItems: "center",
            bgcolor: "var(--snackbar-error-bg)",
            color: "var(--danger-text-strong)",
            border: "1px solid var(--danger-border)",
            borderRadius: "var(--radius-md)",
            boxShadow: "var(--shadow-modal)",
            px: 2,
            py: 0.875,
            fontSize: "0.875rem",
            fontWeight: 500,
            backdropFilter: "blur(8px)",
            "& .MuiAlert-icon": {
              color: "var(--danger-icon)",
              mr: 1.25,
              py: 0,
              alignItems: "center",
            },
            "& .MuiAlert-message": {
              py: 0.25,
            },
            "& .MuiAlert-action": {
              pt: 0,
              pl: 1.5,
              alignItems: "center",
            },
          }}
        >
          {apiError}
        </Alert>
      </Snackbar>
    </>
  );
};

export default Game;
