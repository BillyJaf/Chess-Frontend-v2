import { useState } from "react";
import { Tooltip } from "@mui/material";
import { ChessKnight, Plus, Volume2, VolumeX } from "lucide-react";
import { useUiPreferences } from "../../../context/UiPreferencesContext";
import AppearancePopover from "./AppearancePopover";
import BackendStatusPill from "./BackendStatusPill";
import NewGameModal from "./NewGameModal";
import ShortcutsModal from "./ShortcutsModal";
import styles from "./NavigationBar.module.css";

export interface NavigationBarProps {
  newGameModalOpen?: boolean;
  setNewGameModalOpen?: (open: boolean) => void;
  shortcutsModalOpen?: boolean;
  setShortcutsModalOpen?: (open: boolean) => void;
}

const NavigationBar: React.FC<NavigationBarProps> = ({
  newGameModalOpen: controlledNewGameOpen,
  setNewGameModalOpen: setControlledNewGameOpen,
  shortcutsModalOpen: controlledShortcutsOpen,
  setShortcutsModalOpen: setControlledShortcutsOpen,
}) => {
  const { soundEnabled, toggleSound } = useUiPreferences();

  const [internalNewGameOpen, setInternalNewGameOpen] =
    useState<boolean>(false);
  const [internalShortcutsOpen, setInternalShortcutsOpen] =
    useState<boolean>(false);

  const newGameOpen = controlledNewGameOpen ?? internalNewGameOpen;
  const setNewGameOpen = setControlledNewGameOpen ?? setInternalNewGameOpen;

  const shortcutsOpen = controlledShortcutsOpen ?? internalShortcutsOpen;
  const setShortcutsOpen =
    setControlledShortcutsOpen ?? setInternalShortcutsOpen;

  return (
    <>
      <header className={styles.header}>
        <div className={styles.inner}>
          <div className={styles.brandGroup}>
            <div className={styles.brand}>
              <span className={styles.emblem} aria-hidden="true">
                <ChessKnight size={18} strokeWidth={1.75} />
              </span>
              <span className={styles.wordmark}>Chess</span>
            </div>
            <BackendStatusPill />
          </div>
          <div className={styles.actions}>
            <Tooltip
              title={soundEnabled ? "Mute move sounds" : "Unmute move sounds"}
              arrow
              enterDelay={250}
            >
              <button
                type="button"
                className={`${styles.iconButton} ${
                  !soundEnabled ? styles.iconButtonMuted : ""
                }`}
                onClick={toggleSound}
                aria-label={
                  soundEnabled ? "Mute move sounds" : "Unmute move sounds"
                }
                aria-pressed={!soundEnabled}
                data-action="toggle-sound"
                data-sound-enabled={soundEnabled ? "true" : "false"}
              >
                {soundEnabled ? (
                  <Volume2 size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <VolumeX size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </Tooltip>

            <AppearancePopover onOpenShortcuts={() => setShortcutsOpen(true)} />

            <button
              type="button"
              className={styles.newGameButton}
              onClick={() => setNewGameOpen(true)}
              aria-label="New Game"
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className={styles.newGameLabelFull} aria-hidden="true">
                New Game
              </span>
              <span className={styles.newGameLabelCompact} aria-hidden="true">
                New
              </span>
            </button>
          </div>
        </div>
      </header>
      <NewGameModal modalOpen={newGameOpen} setModalOpen={setNewGameOpen} />
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </>
  );
};

export default NavigationBar;
