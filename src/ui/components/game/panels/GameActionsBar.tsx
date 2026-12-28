import React, { useEffect, useRef, useState } from "react";
import { Menu, MenuItem } from "@mui/material";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Copy,
  FileText,
  Flag,
  Lightbulb,
  Loader2,
  Undo2,
} from "lucide-react";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { generatePgn } from "../../../utils/pgn";
import styles from "./GameActionsBar.module.css";

type CopiedKind = "fen" | "pgn";

const EXPORT_MENU_ID = "game-export-menu";
const CLIPBOARD_COPY_ERROR = "Could not copy to clipboard.";

const GameActionsBar: React.FC = () => {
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
    canUndo,
    flipBoard,
    setApiError,
  } = useGameSettings();
  const {
    hintMove,
    hintSan,
    hintLoading,
    canRequestHint,
    toggleHint,
    undoMove,
    resignGame,
  } = useGameVisuals();

  const [confirmingResign, setConfirmingResign] = useState(false);
  const [exportAnchorEl, setExportAnchorEl] =
    useState<HTMLButtonElement | null>(null);
  const [copiedKind, setCopiedKind] = useState<CopiedKind | null>(null);
  const copyTimeoutRef = useRef<number | null>(null);

  const isFlipped = boardOrientation !== playerColour;
  const exportMenuOpen = exportAnchorEl !== null;

  useEffect(() => {
    setConfirmingResign(false);
  }, [gameId, termination, timeline.length]);

  useEffect(() => {
    setCopiedKind(null);
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = null;
    }
  }, [displayedEntry.fen, timeline.length, termination]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmingResign) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setConfirmingResign(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmingResign]);

  const clearCopiedState = () => {
    setCopiedKind(null);
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = null;
    }
  };

  const scheduleCopiedReset = (kind: CopiedKind) => {
    setCopiedKind(kind);
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopiedKind(null);
      copyTimeoutRef.current = null;
    }, 1500);
  };

  const handleCopyFen = async () => {
    setExportAnchorEl(null);
    try {
      await navigator.clipboard.writeText(displayedEntry.fen);
      setApiError((prev) => (prev === CLIPBOARD_COPY_ERROR ? null : prev));
      scheduleCopiedReset("fen");
    } catch {
      clearCopiedState();
      setApiError(CLIPBOARD_COPY_ERROR);
    }
  };

  const handleCopyPgn = async () => {
    setExportAnchorEl(null);
    const pgn = generatePgn({
      timeline,
      initialFen,
      playerColour,
      botModel,
      termination,
    });
    try {
      await navigator.clipboard.writeText(pgn);
      setApiError((prev) => (prev === CLIPBOARD_COPY_ERROR ? null : prev));
      scheduleCopiedReset("pgn");
    } catch {
      clearCopiedState();
      setApiError(CLIPBOARD_COPY_ERROR);
    }
  };

  const handleStartResign = () => {
    if (termination !== null) {
      return;
    }
    setExportAnchorEl(null);
    setConfirmingResign(true);
  };

  const handleConfirmResign = () => {
    setConfirmingResign(false);
    resignGame();
  };

  const handleOpenExportMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    setExportAnchorEl(event.currentTarget);
  };

  const handleCloseExportMenu = () => {
    setExportAnchorEl(null);
  };

  let hintTitle: string;
  if (hintLoading) {
    hintTitle = "Cancel hint request";
  } else if (hintMove !== null) {
    hintTitle = hintSan ? `Hide hint · Suggested: ${hintSan}` : "Hide hint";
  } else if (canRequestHint) {
    hintTitle = "Show best move hint";
  } else {
    hintTitle = "Hint is available on your live turn";
  }

  let primaryCopyLabel = "Copy FEN";
  if (copiedKind === "fen") {
    primaryCopyLabel = "FEN Copied";
  } else if (copiedKind === "pgn") {
    primaryCopyLabel = "PGN Copied";
  }

  return (
    <div
      className={styles.actionsBar}
      role="toolbar"
      aria-label="Game actions"
      data-actions-bar="true"
    >
      <div className={styles.primaryRow}>
        <button
          type="button"
          className={styles.actionButton}
          disabled={!canUndo}
          onClick={undoMove}
          title={canUndo ? "Undo last turn" : "No prior turn to undo"}
          data-action="undo"
        >
          <Undo2 size={14} strokeWidth={1.9} aria-hidden="true" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          className={`${styles.actionButton} ${
            hintMove !== null ? styles.hintButtonActive : ""
          }`}
          disabled={!canRequestHint && !hintLoading}
          onClick={toggleHint}
          aria-pressed={hintMove !== null}
          title={hintTitle}
          aria-label={
            hintLoading
              ? "Cancel hint request"
              : hintSan
                ? `Hint: ${hintSan}`
                : "Hint"
          }
          aria-busy={hintLoading ? "true" : undefined}
          data-action="hint"
          data-hint-active={hintMove !== null ? "true" : undefined}
        >
          {hintLoading ? (
            <Loader2
              size={14}
              strokeWidth={2}
              className={styles.spinner}
              aria-hidden="true"
            />
          ) : (
            <Lightbulb size={14} strokeWidth={1.9} aria-hidden="true" />
          )}
          <span>{hintLoading ? "Hint…" : "Hint"}</span>
        </button>

        <button
          type="button"
          className={`${styles.actionButton} ${
            isFlipped ? styles.flipButtonActive : ""
          }`}
          onClick={flipBoard}
          aria-pressed={isFlipped}
          title="Flip board orientation"
          data-action="flip"
          data-flipped={isFlipped ? "true" : "false"}
        >
          <ArrowUpDown size={14} strokeWidth={1.9} aria-hidden="true" />
          <span>Flip</span>
        </button>
      </div>

      {confirmingResign && termination === null ? (
        <div
          className={styles.confirmRow}
          role="group"
          aria-label="Confirm resignation"
          data-resign-confirm-row="true"
        >
          <button
            type="button"
            className={styles.confirmResignButton}
            onClick={handleConfirmResign}
            data-action="resign-confirm"
          >
            <Flag size={13} strokeWidth={2} aria-hidden="true" />
            <span>Confirm?</span>
          </button>
          <button
            type="button"
            className={styles.cancelResignButton}
            onClick={() => setConfirmingResign(false)}
            data-action="resign-cancel"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className={styles.secondaryRow}>
          <button
            type="button"
            className={`${styles.actionButton} ${styles.resignButton}`}
            disabled={termination !== null}
            onClick={handleStartResign}
            title={
              termination !== null ? "Game has ended" : "Resign current game"
            }
            data-action="resign"
          >
            <Flag size={14} strokeWidth={1.85} aria-hidden="true" />
            <span>Resign</span>
          </button>

          <div
            className={`${styles.exportSplit} ${
              copiedKind !== null ? styles.exportSplitCopied : ""
            }`}
            data-export-split="true"
          >
            <button
              type="button"
              className={styles.exportPrimaryButton}
              onClick={handleCopyFen}
              title={
                isViewingHistory
                  ? "Copy FEN for viewed move"
                  : "Copy current FEN"
              }
              data-action="copy-fen"
            >
              {copiedKind !== null ? (
                <Check size={14} strokeWidth={2.1} aria-hidden="true" />
              ) : (
                <Copy size={14} strokeWidth={1.8} aria-hidden="true" />
              )}
              <span>{primaryCopyLabel}</span>
            </button>

            <button
              type="button"
              className={`${styles.exportMenuTrigger} ${
                exportMenuOpen ? styles.exportMenuTriggerOpen : ""
              }`}
              onClick={handleOpenExportMenu}
              aria-label="Copy FEN or PGN"
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen ? "true" : undefined}
              aria-controls={exportMenuOpen ? EXPORT_MENU_ID : undefined}
              title="Copy FEN or PGN"
              data-action="export-menu"
            >
              <ChevronDown
                size={14}
                strokeWidth={2}
                className={`${styles.exportChevron} ${
                  exportMenuOpen ? styles.exportChevronOpen : ""
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      )}

      <Menu
        id={EXPORT_MENU_ID}
        anchorEl={exportAnchorEl}
        open={exportMenuOpen}
        onClose={handleCloseExportMenu}
        anchorOrigin={{
          vertical: "top",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
        slotProps={{
          paper: {
            sx: {
              mb: 0.75,
              minWidth: 196,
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
        <MenuItem
          onClick={handleCopyFen}
          data-export-option="fen"
          sx={{
            borderRadius: "var(--radius-sm)",
            px: 1.25,
            py: 0.85,
            fontSize: "0.8125rem",
            fontWeight: 500,
            color: "var(--text-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            "&:hover": {
              bgcolor: "var(--bg-surface-hover)",
            },
          }}
        >
          <span className={styles.menuItemLabel}>
            {copiedKind === "fen" ? (
              <Check
                size={14}
                strokeWidth={2.2}
                color="var(--accent-primary-hover)"
                aria-hidden="true"
              />
            ) : (
              <Copy size={14} strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>Copy FEN</span>
          </span>
          <span className={styles.menuItemHint}>
            {isViewingHistory ? `Ply ${displayedEntry.ply}` : "Current"}
          </span>
        </MenuItem>

        <MenuItem
          onClick={handleCopyPgn}
          data-export-option="pgn"
          sx={{
            borderRadius: "var(--radius-sm)",
            px: 1.25,
            py: 0.85,
            fontSize: "0.8125rem",
            fontWeight: 500,
            color: "var(--text-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            "&:hover": {
              bgcolor: "var(--bg-surface-hover)",
            },
          }}
        >
          <span className={styles.menuItemLabel}>
            {copiedKind === "pgn" ? (
              <Check
                size={14}
                strokeWidth={2.2}
                color="var(--accent-primary-hover)"
                aria-hidden="true"
              />
            ) : (
              <FileText size={14} strokeWidth={1.85} aria-hidden="true" />
            )}
            <span>Copy PGN</span>
          </span>
          <span className={styles.menuItemHint}>Full game</span>
        </MenuItem>
      </Menu>
    </div>
  );
};

export default GameActionsBar;
