import React, { useEffect, useMemo, useState } from "react";
import { Menu, MenuItem } from "@mui/material";
import { Check, ChessKing, ChevronDown } from "lucide-react";
import type { BotModel } from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import type { PlayerColour } from "../../../types/types";
import { pieceGroupLabel, pieceImagePath } from "../../../utils/helpers";
import {
  computeMaterialSummaryFromTimeline,
  getSideToMoveFromFen,
} from "../../../utils/material";
import styles from "./PlayerStrip.module.css";

const BOT_DIFFICULTY_OPTIONS: { value: BotModel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

const BOT_MODEL_LABELS: Record<BotModel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

const ELAPSED_TIMER_THRESHOLD_MS = 1500;
const ELAPSED_TIMER_TICK_MS = 100;

function formatElapsedSeconds(elapsedMs: number): string {
  const tenths = Math.floor(Math.max(0, elapsedMs) / 100);
  return `${(tenths / 10).toFixed(1)}s`;
}

export interface PlayerStripProps {
  colour: PlayerColour;
  placement: "top" | "bottom";
}

const PlayerStrip: React.FC<PlayerStripProps> = ({ colour, placement }) => {
  const {
    initialFen,
    playerColour,
    botModel,
    timeline,
    displayedEntry,
    isViewingHistory,
    termination,
    setBotModel,
  } = useGameSettings();
  const { botThinking } = useGameVisuals();

  const isBot = colour !== playerColour;
  const isWhite = colour === "White";
  const isBotThinking = isBot && botThinking;

  const [menuState, setMenuState] = useState<{
    anchorEl: HTMLButtonElement;
    placement: "top" | "bottom";
  } | null>(null);
  const [thinkingElapsedMs, setThinkingElapsedMs] = useState<number>(0);

  const difficultyMenuOpen =
    menuState !== null &&
    menuState.placement === placement &&
    isBot &&
    !botThinking;

  useEffect(() => {
    if (!isBot || botThinking) {
      setMenuState(null);
    }
  }, [isBot, botThinking]);

  useEffect(() => {
    if (!isBotThinking) {
      setThinkingElapsedMs(0);
      return;
    }

    const startedAt = performance.now();
    setThinkingElapsedMs(0);

    const intervalId = window.setInterval(() => {
      setThinkingElapsedMs(performance.now() - startedAt);
    }, ELAPSED_TIMER_TICK_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isBotThinking]);

  const material = useMemo(
    () =>
      computeMaterialSummaryFromTimeline(
        timeline,
        displayedEntry.ply,
        initialFen,
      ),
    [timeline, displayedEntry.ply, initialFen],
  );
  const sideMaterial = material[colour];

  const sideToMove = getSideToMoveFromFen(displayedEntry.fen);
  const isPositionActive =
    displayedEntry.gameOver === null &&
    (isViewingHistory || termination === null);
  const isActiveTurn = isPositionActive && sideToMove === colour;

  const showElapsedTimer =
    isBotThinking && thinkingElapsedMs >= ELAPSED_TIMER_THRESHOLD_MS;

  const handleDifficultyClick = (
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    if (botThinking) {
      return;
    }
    setMenuState({ anchorEl: event.currentTarget, placement });
  };

  const handleDifficultyClose = () => {
    setMenuState(null);
  };

  const handleSelectDifficulty = (model: BotModel) => {
    setBotModel(model);
    setMenuState(null);
  };

  const capturedGroups = sideMaterial.capturedPieces.map(({ piece, count }) => {
    const imagePath = pieceImagePath(piece);
    if (!imagePath) {
      return null;
    }

    const isPieceWhite = piece === piece.toUpperCase();
    const groupLabel = pieceGroupLabel(piece, count);
    const icons: React.ReactNode[] = [];

    for (let i = 0; i < count; i++) {
      icons.push(
        <img
          key={`${piece}-${i}`}
          className={`${styles.piece} ${
            isPieceWhite ? styles.pieceWhite : styles.pieceBlack
          }`}
          src={imagePath}
          alt=""
          aria-hidden="true"
          draggable={false}
        />,
      );
    }

    return (
      <span
        key={`${piece}-group`}
        className={styles.pieceGroup}
        role="img"
        aria-label={groupLabel || undefined}
        data-captured-piece={piece}
        data-captured-count={count}
      >
        {icons}
      </span>
    );
  });

  const menuId = `bot-difficulty-menu-${placement}`;

  return (
    <div
      className={`${styles.strip} ${isActiveTurn ? styles.stripActive : ""}`}
      data-player-strip={placement}
      data-strip-colour={colour}
      data-strip-role={isBot ? "bot" : "player"}
      data-active-turn={isActiveTurn ? "true" : "false"}
    >
      <div className={styles.identity}>
        <span
          className={`${styles.turnDot} ${
            isActiveTurn ? styles.turnDotActive : ""
          }`}
          aria-hidden="true"
        />
        <span
          className={`${styles.avatar} ${
            isWhite ? styles.avatarWhite : styles.avatarBlack
          }`}
          aria-hidden="true"
        >
          <ChessKing size={14} strokeWidth={1.75} />
        </span>

        {isBot ? (
          <>
            <span className={styles.name}>Bot</span>
            <span className={styles.separator} aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              className={`${styles.difficultyButton} ${
                difficultyMenuOpen ? styles.difficultyButtonOpen : ""
              }`}
              onClick={handleDifficultyClick}
              disabled={botThinking}
              aria-label="Bot difficulty"
              aria-haspopup="menu"
              aria-expanded={difficultyMenuOpen ? "true" : undefined}
              aria-controls={difficultyMenuOpen ? menuId : undefined}
              data-bot-difficulty={botModel}
            >
              <span>{BOT_MODEL_LABELS[botModel]}</span>
              <ChevronDown
                size={13}
                strokeWidth={2}
                className={`${styles.difficultyChevron} ${
                  difficultyMenuOpen ? styles.difficultyChevronOpen : ""
                }`}
                aria-hidden="true"
              />
            </button>
            <Menu
              id={menuId}
              anchorEl={menuState?.anchorEl ?? null}
              open={difficultyMenuOpen}
              onClose={handleDifficultyClose}
              anchorOrigin={{
                vertical: placement === "top" ? "bottom" : "top",
                horizontal: "left",
              }}
              transformOrigin={{
                vertical: placement === "top" ? "top" : "bottom",
                horizontal: "left",
              }}
              slotProps={{
                paper: {
                  sx: {
                    mt: placement === "top" ? 0.75 : 0,
                    mb: placement === "bottom" ? 0.75 : 0,
                    minWidth: 164,
                    bgcolor: "var(--bg-surface-elevated)",
                    color: "var(--text-primary)",
                    border: "1px solid var(--border-strong)",
                    borderRadius: "var(--radius-md)",
                    boxShadow: "var(--shadow-modal)",
                    backgroundImage: "none",
                    p: 0.5,
                  },
                },
                list: {
                  dense: true,
                  sx: {
                    p: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                  },
                },
              }}
            >
              {BOT_DIFFICULTY_OPTIONS.map(({ value, label }) => {
                const isSelected = value === botModel;
                return (
                  <MenuItem
                    key={value}
                    selected={isSelected}
                    onClick={() => handleSelectDifficulty(value)}
                    data-difficulty-option={value}
                    sx={{
                      borderRadius: "var(--radius-sm)",
                      px: 1.25,
                      py: 0.75,
                      fontSize: "0.8125rem",
                      fontWeight: isSelected ? 600 : 500,
                      color: isSelected
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1.5,
                      "&:hover": {
                        bgcolor: "var(--bg-surface-hover)",
                        color: "var(--text-primary)",
                      },
                      "&.Mui-selected": {
                        bgcolor: "var(--accent-soft)",
                        color: "var(--text-primary)",
                        "&:hover": {
                          bgcolor: "var(--accent-soft-hover)",
                        },
                      },
                    }}
                  >
                    <span>{label}</span>
                    {isSelected && (
                      <Check
                        size={14}
                        strokeWidth={2.25}
                        color="var(--accent-primary-hover)"
                        aria-hidden="true"
                      />
                    )}
                  </MenuItem>
                );
              })}
            </Menu>
            {isBotThinking && (
              <span className={styles.thinkingPill}>
                <span>Thinking…</span>
                {showElapsedTimer && (
                  <span
                    className={styles.thinkingTimer}
                    aria-hidden="true"
                    data-thinking-timer="true"
                  >
                    {formatElapsedSeconds(thinkingElapsedMs)}
                  </span>
                )}
              </span>
            )}
          </>
        ) : (
          <span className={styles.playerLabel}>
            <span className={styles.name}>You</span>
            <span className={styles.colourTag}>({colour})</span>
          </span>
        )}
      </div>

      <div className={styles.material}>
        <div
          className={styles.capturedPieces}
          role="group"
          aria-label="Captured pieces"
        >
          {capturedGroups}
        </div>
        {sideMaterial.materialAdvantage > 0 && (
          <span
            className={styles.advantageBadge}
            data-material-advantage={sideMaterial.materialAdvantage}
            aria-label={`Material advantage plus ${sideMaterial.materialAdvantage}`}
          >
            +{sideMaterial.materialAdvantage}
          </span>
        )}
      </div>

      {isBotThinking && (
        <div className={styles.thinkingBar} aria-hidden="true">
          <div className={styles.thinkingShimmer} />
        </div>
      )}
    </div>
  );
};

export default PlayerStrip;
