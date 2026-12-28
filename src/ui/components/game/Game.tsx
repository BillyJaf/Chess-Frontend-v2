import { Alert, Fade, IconButton, Snackbar } from "@mui/material";
import { CircleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import Board from "./board/Board";
import PlayerStrip from "./board/PlayerStrip";
import GameOverModal from "./gameOver/GameOverModal";
import styles from "./Game.module.css";
import GameSidebar from "./panels/GameSidebar";
import { useGameSettings } from "../../context/GameSettingsContext";
import { useGameVisuals } from "../../context/GameVisualsContext";
import { oppositeColour } from "../../context/gameState";
import { useBeforeUnloadGuard } from "../../hooks/useBeforeUnloadGuard";

const HINT_ESCAPE_BLOCKING_SELECTOR = [
  '[role="dialog"]:not([aria-hidden="true"])',
  '[role="alertdialog"]:not([aria-hidden="true"])',
  '[role="menu"]:not([aria-hidden="true"])',
  ".MuiModal-root:not(.MuiModal-hidden)",
  '[data-resign-confirm-row="true"]',
].join(", ");

export interface GameProps {
  onOpenNewGame?: () => void;
}

const Game: React.FC<GameProps> = ({ onOpenNewGame }) => {
  const {
    apiError,
    failedRequest,
    setApiError,
    boardOrientation,
    timeline,
    termination,
  } = useGameSettings();
  const { hintMove, hintLoading, clearHint } = useGameVisuals();

  useBeforeUnloadGuard(timeline.length > 1 && termination === null);

  const isErrorToastOpen = apiError !== null && failedRequest === null;
  const [displayedApiError, setDisplayedApiError] = useState<string | null>(
    null,
  );

  if (isErrorToastOpen && apiError !== displayedApiError) {
    setDisplayedApiError(apiError);
  }

  const hasActiveHint = hintMove !== null || hintLoading;

  useEffect(() => {
    if (!hasActiveHint || typeof window === "undefined") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      if (document.querySelector(HINT_ESCAPE_BLOCKING_SELECTOR) !== null) {
        return;
      }

      clearHint();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasActiveHint, clearHint]);

  const topColour = oppositeColour(boardOrientation);
  const bottomColour = boardOrientation;

  return (
    <>
      <GameOverModal onOpenNewGame={onOpenNewGame} />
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
            <GameSidebar onOpenNewGame={onOpenNewGame} />
          </aside>
        </div>
      </main>
      <Snackbar
        open={isErrorToastOpen}
        autoHideDuration={6000}
        onClose={(_event, reason) => {
          if (reason === "clickaway") {
            return;
          }
          setApiError(null);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        slots={{ transition: Fade }}
        slotProps={{
          transition: {
            onExited: () => setDisplayedApiError(null),
          },
        }}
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
          {displayedApiError}
        </Alert>
      </Snackbar>
    </>
  );
};

export default Game;
