import { Box, Button, Dialog, IconButton, Typography } from "@mui/material";
import {
  ArrowLeftRight,
  Crown,
  Eye,
  Flag,
  Handshake,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import { useState } from "react";
import type { BotModel } from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { oppositeColour } from "../../../context/gameState";
import type { LocalTermination, PlayerColour } from "../../../types/types";
import { formatTerminationSummary } from "../../../utils/moveNotation";
import NewGameModal from "../../general/navigationBar/NewGameModal";

const BOT_MODEL_LABELS: Record<BotModel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

const dialogBackdropStyle = {
  backgroundColor: "var(--backdrop-scrim)",
  backdropFilter: "blur(4px)",
};

const dialogPaperStyle = {
  width: "100%",
  maxWidth: 388,
  m: 2,
  bgcolor: "var(--bg-surface-elevated)",
  color: "var(--text-primary)",
  border: "1px solid var(--border-strong)",
  borderRadius: "var(--radius-lg)",
  boxShadow: "var(--shadow-modal)",
  backgroundImage: "none",
  overflow: "hidden",
};

interface GameOverSnapshot {
  termination: LocalTermination;
  playerColour: PlayerColour;
  botModel: BotModel;
  movesPlayed: number;
  pliesPlayed: number;
}

const GameOverModal: React.FC = () => {
  const {
    initialFen,
    playerColour,
    botModel,
    timeline,
    termination,
    startNewGame,
  } = useGameSettings();
  const { setVisualGameOver } = useGameVisuals();

  const [dismissedTermination, setDismissedTermination] =
    useState<LocalTermination | null>(null);
  const [snapshot, setSnapshot] = useState<GameOverSnapshot | null>(null);
  const [newGameModalOpen, setNewGameModalOpen] = useState<boolean>(false);

  const pliesPlayed = Math.max(0, timeline.length - 1);
  const movesPlayed = Math.ceil(pliesPlayed / 2);

  if (termination !== null && snapshot?.termination !== termination) {
    setSnapshot({
      termination,
      playerColour,
      botModel,
      movesPlayed,
      pliesPlayed,
    });
  }

  const isOpen = termination !== null && dismissedTermination !== termination;
  const activeSnapshot = snapshot;
  const summary = activeSnapshot
    ? formatTerminationSummary(
        activeSnapshot.termination,
        activeSnapshot.playerColour,
      )
    : null;

  const headline =
    summary?.outcome === "win" ? "You Won!" : (summary?.headline ?? "");
  const reason = summary?.reason ?? "";
  const isResignation = activeSnapshot?.termination.kind === "resignation";

  const handleDismiss = () => {
    if (termination !== null) {
      setDismissedTermination(termination);
    }
    setVisualGameOver(null);
  };

  const handleRematch = () => {
    setVisualGameOver(null);
    startNewGame({
      initialFen,
      playerColour,
      botModel,
    });
  };

  const handleSwapSides = () => {
    const nextColour = oppositeColour(playerColour);
    setVisualGameOver(null);
    startNewGame({
      initialFen,
      playerColour: nextColour,
      boardOrientation: nextColour,
      botModel,
    });
  };

  const handleOpenNewGame = () => {
    handleDismiss();
    setNewGameModalOpen(true);
  };

  let headerBg = "transparent";
  let iconBg = "var(--bg-surface)";
  let iconBorder = "1px solid var(--border-strong)";
  let iconColor = "var(--text-secondary)";

  if (summary?.outcome === "win") {
    headerBg =
      "linear-gradient(180deg, rgba(47, 158, 102, 0.14) 0%, rgba(47, 158, 102, 0) 100%)";
    iconBg = "var(--accent-soft)";
    iconBorder = "1px solid rgba(47, 158, 102, 0.4)";
    iconColor = "var(--focus-ring)";
  } else if (summary?.outcome === "loss") {
    headerBg =
      "linear-gradient(180deg, rgba(239, 68, 68, 0.12) 0%, rgba(239, 68, 68, 0) 100%)";
    iconBg = "var(--danger-soft)";
    iconBorder = "1px solid var(--danger-border)";
    iconColor = "var(--danger-text)";
  }

  return (
    <>
      <Dialog
        open={isOpen}
        onClose={handleDismiss}
        maxWidth={false}
        aria-labelledby="game-over-dialog-title"
        aria-describedby="game-over-dialog-reason"
        slotProps={{
          backdrop: { sx: dialogBackdropStyle },
          paper: { sx: dialogPaperStyle },
        }}
      >
        <Box
          sx={{
            position: "relative",
            px: 3,
            pt: 3.25,
            pb: 2.75,
            background: headerBg,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
          }}
          data-game-over-modal="true"
          data-outcome={summary?.outcome ?? undefined}
        >
          <IconButton
            aria-label="Close"
            onClick={handleDismiss}
            size="small"
            sx={{
              position: "absolute",
              top: 12,
              right: 12,
              color: "var(--text-secondary)",
              borderRadius: "var(--radius-sm)",
              p: 0.625,
              "&:hover": {
                color: "var(--text-primary)",
                bgcolor: "var(--bg-surface-hover)",
              },
            }}
          >
            <X size={17} strokeWidth={1.75} aria-hidden="true" />
          </IconButton>

          <Box
            aria-hidden="true"
            sx={{
              width: 52,
              height: 52,
              borderRadius: "var(--radius-lg)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              bgcolor: iconBg,
              border: iconBorder,
              color: iconColor,
            }}
          >
            {summary?.outcome === "draw" ? (
              <Handshake size={24} strokeWidth={1.75} />
            ) : isResignation ? (
              <Flag size={22} strokeWidth={1.75} />
            ) : (
              <Crown size={24} strokeWidth={1.75} />
            )}
          </Box>

          <Typography
            id="game-over-dialog-title"
            variant="h6"
            component="h2"
            sx={{
              mt: 1.75,
              fontSize: "1.3125rem",
              fontWeight: 600,
              letterSpacing: "-0.02em",
              lineHeight: 1.2,
              color: "var(--text-primary)",
            }}
          >
            {headline}
          </Typography>

          <Typography
            id="game-over-dialog-reason"
            variant="body2"
            sx={{
              mt: 0.625,
              fontSize: "0.875rem",
              fontWeight: 500,
              color: "var(--text-secondary)",
            }}
          >
            {reason}
          </Typography>

          {activeSnapshot && (
            <Box
              sx={{
                mt: 2.25,
                width: "100%",
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                bgcolor: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
              }}
              data-game-over-stats="true"
            >
              <Box
                sx={{
                  py: 1.125,
                  px: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 0.25,
                  borderRight: "1px solid var(--border-subtle)",
                }}
                title={`${activeSnapshot.pliesPlayed} ${
                  activeSnapshot.pliesPlayed === 1 ? "ply" : "plies"
                }`}
              >
                <Typography
                  component="span"
                  sx={{
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    lineHeight: 1.2,
                  }}
                >
                  Moves
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    color: "var(--text-primary)",
                    lineHeight: 1.3,
                  }}
                >
                  {activeSnapshot.movesPlayed}
                </Typography>
              </Box>

              <Box
                sx={{
                  py: 1.125,
                  px: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 0.25,
                  borderRight: "1px solid var(--border-subtle)",
                }}
              >
                <Typography
                  component="span"
                  sx={{
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    lineHeight: 1.2,
                  }}
                >
                  Color
                </Typography>
                <Box
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.625,
                  }}
                >
                  <Box
                    component="span"
                    aria-hidden="true"
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      bgcolor:
                        activeSnapshot.playerColour === "White"
                          ? "#F3F4F6"
                          : "#111318",
                      border:
                        activeSnapshot.playerColour === "White"
                          ? "1px solid var(--swatch-white-border)"
                          : "1px solid var(--swatch-black-border)",
                      flexShrink: 0,
                    }}
                  />
                  <Typography
                    component="span"
                    sx={{
                      fontSize: "0.84375rem",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      lineHeight: 1.3,
                    }}
                  >
                    {activeSnapshot.playerColour}
                  </Typography>
                </Box>
              </Box>

              <Box
                sx={{
                  py: 1.125,
                  px: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 0.25,
                }}
              >
                <Typography
                  component="span"
                  sx={{
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    lineHeight: 1.2,
                  }}
                >
                  Difficulty
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    fontSize: "0.84375rem",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    lineHeight: 1.3,
                  }}
                >
                  {BOT_MODEL_LABELS[activeSnapshot.botModel]}
                </Typography>
              </Box>
            </Box>
          )}

          <Box
            sx={{
              mt: 2.5,
              width: "100%",
              display: "flex",
              flexDirection: "column",
              gap: 1,
            }}
          >
            <Button
              fullWidth
              variant="contained"
              onClick={handleRematch}
              startIcon={
                <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
              }
              data-action="modal-rematch"
              sx={{
                height: 40,
                borderRadius: "var(--radius-sm)",
                fontSize: "0.875rem",
                fontWeight: 600,
                boxShadow: "none",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                "&:hover": {
                  bgcolor: "var(--accent-primary-hover)",
                  boxShadow: "0 2px 10px rgba(47, 158, 102, 0.28)",
                },
              }}
            >
              Rematch
            </Button>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 1,
              }}
            >
              <Button
                fullWidth
                variant="outlined"
                onClick={handleSwapSides}
                startIcon={
                  <ArrowLeftRight
                    size={15}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                }
                data-action="modal-swap-sides"
                sx={{
                  height: 38,
                  borderRadius: "var(--radius-sm)",
                  fontSize: "0.84375rem",
                  fontWeight: 500,
                  color: "var(--text-primary)",
                  borderColor: "var(--border-strong)",
                  bgcolor: "var(--bg-surface)",
                  "&:hover": {
                    bgcolor: "var(--bg-surface-hover)",
                    borderColor: "rgba(255, 255, 255, 0.24)",
                  },
                }}
              >
                Swap Sides
              </Button>

              <Button
                fullWidth
                variant="outlined"
                onClick={handleOpenNewGame}
                startIcon={
                  <Plus size={15} strokeWidth={2} aria-hidden="true" />
                }
                data-action="modal-new-game"
                sx={{
                  height: 38,
                  borderRadius: "var(--radius-sm)",
                  fontSize: "0.84375rem",
                  fontWeight: 500,
                  color: "var(--text-primary)",
                  borderColor: "var(--border-strong)",
                  bgcolor: "var(--bg-surface)",
                  "&:hover": {
                    bgcolor: "var(--bg-surface-hover)",
                    borderColor: "rgba(255, 255, 255, 0.24)",
                  },
                }}
              >
                New Game
              </Button>
            </Box>

            <Button
              fullWidth
              variant="text"
              onClick={handleDismiss}
              startIcon={
                <Eye size={15} strokeWidth={1.85} aria-hidden="true" />
              }
              data-action="modal-review-board"
              sx={{
                height: 36,
                borderRadius: "var(--radius-sm)",
                fontSize: "0.84375rem",
                fontWeight: 500,
                color: "var(--text-secondary)",
                "&:hover": {
                  color: "var(--text-primary)",
                  bgcolor: "var(--bg-surface-hover)",
                },
              }}
            >
              Review Board
            </Button>
          </Box>
        </Box>
      </Dialog>

      <NewGameModal
        modalOpen={newGameModalOpen}
        setModalOpen={setNewGameModalOpen}
      />
    </>
  );
};

export default GameOverModal;
