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
import { oppositeColour } from "../../../context/gameState";
import type { LocalTermination, PlayerColour } from "../../../types/types";
import { BOT_MODEL_LABELS } from "../../../utils/constants";
import { formatTerminationSummary } from "../../../utils/moveNotation";

const dialogBackdropStyle = {
  backgroundColor: "var(--backdrop-scrim)",
  backdropFilter: "blur(4px)",
};

const dialogPaperStyle = {
  width: "100%",
  maxWidth: 388,
  maxHeight: { xs: "calc(100vh - 24px)", sm: "calc(100vh - 32px)" },
  m: { xs: 1.5, sm: 2 },
  bgcolor: "var(--bg-surface-elevated)",
  color: "var(--text-primary)",
  border: "1px solid var(--border-strong)",
  borderRadius: "var(--radius-lg)",
  boxShadow: "var(--shadow-modal)",
  backgroundImage: "none",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};

interface GameOverSnapshot {
  termination: LocalTermination;
  playerColour: PlayerColour;
  botModel: BotModel;
  movesPlayed: number;
  pliesPlayed: number;
}

export interface GameOverModalProps {
  onOpenNewGame?: () => void;
}

const GameOverModal: React.FC<GameOverModalProps> = ({ onOpenNewGame }) => {
  const {
    initialFen,
    playerColour,
    botModel,
    timeline,
    termination,
    startNewGame,
  } = useGameSettings();

  const [dismissedTermination, setDismissedTermination] =
    useState<LocalTermination | null>(null);
  const [snapshot, setSnapshot] = useState<GameOverSnapshot | null>(null);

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
  };

  const handleRematch = () => {
    startNewGame({
      initialFen,
      playerColour,
      botModel,
    });
  };

  const handleSwapSides = () => {
    const nextColour = oppositeColour(playerColour);
    startNewGame({
      initialFen,
      playerColour: nextColour,
      boardOrientation: nextColour,
      botModel,
    });
  };

  const handleOpenNewGame = () => {
    handleDismiss();
    onOpenNewGame?.();
  };

  let headerBg = "transparent";
  let iconBg = "var(--bg-surface)";
  let iconBorder = "1px solid var(--border-strong)";
  let iconColor = "var(--text-secondary)";

  if (summary?.outcome === "win") {
    headerBg =
      "linear-gradient(180deg, var(--accent-soft) 0%, transparent 100%)";
    iconBg = "var(--accent-soft)";
    iconBorder = "1px solid var(--accent-border)";
    iconColor = "var(--focus-ring)";
  } else if (summary?.outcome === "loss") {
    headerBg =
      "linear-gradient(180deg, var(--danger-soft) 0%, transparent 100%)";
    iconBg = "var(--danger-soft)";
    iconBorder = "1px solid var(--danger-border)";
    iconColor = "var(--danger-text)";
  }

  return (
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
          px: { xs: 2, sm: 3 },
          pt: 3.25,
          pb: 2.75,
          background: headerBg,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          overflowY: "auto",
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
                px: { xs: 0.5, sm: 1 },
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
                  fontSize: { xs: "0.625rem", sm: "0.6875rem" },
                  fontWeight: 600,
                  letterSpacing: { xs: "0.04em", sm: "0.05em" },
                  textTransform: "uppercase",
                  color: "var(--text-muted)",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                Moves
              </Typography>
              <Typography
                component="span"
                sx={{
                  fontFamily: "var(--font-mono)",
                  fontSize: { xs: "0.78125rem", sm: "0.875rem" },
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  color: "var(--text-primary)",
                  lineHeight: 1.3,
                  whiteSpace: "nowrap",
                }}
              >
                {activeSnapshot.movesPlayed}
              </Typography>
            </Box>

            <Box
              sx={{
                py: 1.125,
                px: { xs: 0.5, sm: 1 },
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
                  fontSize: { xs: "0.625rem", sm: "0.6875rem" },
                  fontWeight: 600,
                  letterSpacing: { xs: "0.04em", sm: "0.05em" },
                  textTransform: "uppercase",
                  color: "var(--text-muted)",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                Colour
              </Typography>
              <Box
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: { xs: 0.5, sm: 0.625 },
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
                    fontSize: { xs: "0.75rem", sm: "0.84375rem" },
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    lineHeight: 1.3,
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeSnapshot.playerColour}
                </Typography>
              </Box>
            </Box>

            <Box
              sx={{
                py: 1.125,
                px: { xs: 0.5, sm: 1 },
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 0.25,
              }}
            >
              <Typography
                component="span"
                sx={{
                  fontSize: { xs: "0.625rem", sm: "0.6875rem" },
                  fontWeight: 600,
                  letterSpacing: { xs: "0.04em", sm: "0.05em" },
                  textTransform: "uppercase",
                  color: "var(--text-muted)",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                }}
              >
                Difficulty
              </Typography>
              <Typography
                component="span"
                sx={{
                  fontSize: { xs: "0.75rem", sm: "0.84375rem" },
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  lineHeight: 1.3,
                  whiteSpace: "nowrap",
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
              bgcolor: "var(--accent-button-bg)",
              border: "1px solid var(--border-subtle)",
              "&:hover": {
                bgcolor: "var(--accent-button-hover)",
                boxShadow: "0 2px 10px var(--accent-soft-hover)",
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
                px: { xs: 1, sm: 1.875 },
                borderRadius: "var(--radius-sm)",
                fontSize: "0.84375rem",
                fontWeight: 500,
                whiteSpace: "nowrap",
                color: "var(--text-primary)",
                borderColor: "var(--border-strong)",
                bgcolor: "var(--bg-surface)",
                "&:hover": {
                  bgcolor: "var(--bg-surface-hover)",
                  borderColor: "var(--border-stronger)",
                },
              }}
            >
              Swap Sides
            </Button>

            <Button
              fullWidth
              variant="outlined"
              onClick={handleOpenNewGame}
              startIcon={<Plus size={15} strokeWidth={2} aria-hidden="true" />}
              data-action="modal-new-game"
              sx={{
                height: 38,
                px: { xs: 1, sm: 1.875 },
                borderRadius: "var(--radius-sm)",
                fontSize: "0.84375rem",
                fontWeight: 500,
                whiteSpace: "nowrap",
                color: "var(--text-primary)",
                borderColor: "var(--border-strong)",
                bgcolor: "var(--bg-surface)",
                "&:hover": {
                  bgcolor: "var(--bg-surface-hover)",
                  borderColor: "var(--border-stronger)",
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
            startIcon={<Eye size={15} strokeWidth={1.85} aria-hidden="true" />}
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
  );
};

export default GameOverModal;
