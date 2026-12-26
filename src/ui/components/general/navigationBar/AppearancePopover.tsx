import React, { useState } from "react";
import {
  Box,
  IconButton,
  Popover,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { Check, Keyboard, Moon, Palette, Sun, X } from "lucide-react";
import { useUiPreferences } from "../../../context/UiPreferencesContext";
import { BOARD_THEMES } from "../../../themes/boardThemes";
import type { AppThemeMode } from "../../../themes/Theme";
import styles from "./NavigationBar.module.css";

const POPOVER_ID = "appearance-preferences-popover";

const sectionLabelStyle = {
  display: "block",
  fontSize: "0.7rem",
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "var(--text-secondary)",
  mb: 1,
};

const segmentedGroupStyle = {
  width: "100%",
  bgcolor: "var(--bg-surface)",
  p: "3px",
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--border-subtle)",
  gap: "3px",
  "& .MuiToggleButtonGroup-grouped": {
    flex: 1,
    border: "1px solid transparent",
    borderRadius: "7px !important",
    m: "0 !important",
    py: 0.7,
    px: 1.25,
    fontSize: "0.8125rem",
    fontWeight: 500,
    lineHeight: 1.2,
    color: "var(--text-secondary)",
    backgroundColor: "transparent",
    gap: 0.75,
    transition:
      "background-color 140ms ease, color 140ms ease, border-color 140ms ease",
    "&:hover": {
      backgroundColor: "var(--bg-surface-hover)",
      color: "var(--text-primary)",
    },
    "&.Mui-selected": {
      backgroundColor: "var(--accent-soft)",
      color: "var(--text-primary)",
      border: "1px solid var(--accent-border)",
      fontWeight: 600,
      "&:hover": {
        backgroundColor: "var(--accent-soft-hover)",
      },
    },
  },
};

const compactSwitchStyle = {
  width: 36,
  height: 20,
  padding: 0,
  flexShrink: 0,
  "& .MuiSwitch-switchBase": {
    padding: "2px",
    transitionDuration: "160ms",
    "&.Mui-checked": {
      transform: "translateX(16px)",
      color: "#FFFFFF",
      "& + .MuiSwitch-track": {
        backgroundColor: "var(--accent-primary)",
        borderColor: "var(--accent-primary)",
        opacity: 1,
      },
    },
  },
  "& .MuiSwitch-thumb": {
    width: 16,
    height: 16,
    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.25)",
  },
  "& .MuiSwitch-track": {
    borderRadius: 999,
    backgroundColor: "var(--bg-surface)",
    border: "1px solid var(--border-strong)",
    opacity: 1,
    transition: "background-color 160ms ease, border-color 160ms ease",
  },
};

export interface AppearancePopoverProps {
  onOpenShortcuts: () => void;
}

interface PreferenceToggleConfig {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const AppearancePopover: React.FC<AppearancePopoverProps> = ({
  onOpenShortcuts,
}) => {
  const {
    themeMode,
    boardTheme,
    showCoordinates,
    showLegalMoves,
    animationsEnabled,
    soundEnabled,
    setThemeMode,
    setBoardTheme,
    setShowCoordinates,
    setShowLegalMoves,
    setAnimationsEnabled,
    setSoundEnabled,
  } = useUiPreferences();

  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const open = anchorEl !== null;

  const handleToggleOpen = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl((prev) => (prev ? null : event.currentTarget));
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleOpenShortcuts = () => {
    setAnchorEl(null);
    onOpenShortcuts();
  };

  const toggles: PreferenceToggleConfig[] = [
    {
      id: "showCoordinates",
      label: "Coordinates",
      description: "Rank & file labels on board",
      checked: showCoordinates,
      onChange: setShowCoordinates,
    },
    {
      id: "showLegalMoves",
      label: "Legal Move Hints",
      description: "Dots & capture rings",
      checked: showLegalMoves,
      onChange: setShowLegalMoves,
    },
    {
      id: "animationsEnabled",
      label: "Piece Animations",
      description: "Smooth glide transitions",
      checked: animationsEnabled,
      onChange: setAnimationsEnabled,
    },
    {
      id: "soundEnabled",
      label: "Move Sounds",
      description: "Synthesized wooden audio",
      checked: soundEnabled,
      onChange: setSoundEnabled,
    },
  ];

  return (
    <>
      <Tooltip title="Appearance & board settings" arrow enterDelay={250}>
        <button
          type="button"
          className={`${styles.appearanceButton} ${
            open ? styles.appearanceButtonOpen : ""
          }`}
          onClick={handleToggleOpen}
          aria-label="Appearance settings"
          aria-haspopup="dialog"
          aria-expanded={open ? "true" : undefined}
          aria-controls={open ? POPOVER_ID : undefined}
          data-action="appearance-menu"
        >
          <Palette size={15} strokeWidth={1.75} aria-hidden="true" />
          <span className={styles.appearanceLabel}>Appearance</span>
        </button>
      </Tooltip>

      <Popover
        id={POPOVER_ID}
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "top",
          horizontal: "right",
        }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-label": "Appearance settings",
            sx: {
              mt: 1,
              width: 312,
              maxWidth: "calc(100vw - 24px)",
              bgcolor: "var(--bg-surface-elevated)",
              color: "var(--text-primary)",
              border: "1px solid var(--border-strong)",
              borderRadius: "var(--radius-lg)",
              boxShadow: "var(--shadow-modal)",
              backgroundImage: "none",
              overflow: "hidden",
            },
          },
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2,
            py: 1.375,
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <Typography
            component="h2"
            sx={{
              fontSize: "0.875rem",
              fontWeight: 600,
              letterSpacing: "-0.01em",
              lineHeight: 1.2,
              color: "var(--text-primary)",
            }}
          >
            Appearance
          </Typography>
          <IconButton
            aria-label="Close appearance settings"
            onClick={handleClose}
            size="small"
            sx={{
              color: "var(--text-secondary)",
              borderRadius: "var(--radius-sm)",
              p: 0.5,
              "&:hover": {
                color: "var(--text-primary)",
                bgcolor: "var(--bg-surface-hover)",
              },
            }}
          >
            <X size={15} strokeWidth={1.85} aria-hidden="true" />
          </IconButton>
        </Box>

        <Box
          sx={{
            px: 2,
            py: 1.75,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <Box>
            <Typography component="span" sx={sectionLabelStyle}>
              Theme
            </Typography>
            <ToggleButtonGroup
              fullWidth
              color="primary"
              value={themeMode}
              exclusive
              onChange={(_, value: AppThemeMode | null) => {
                if (value !== null) {
                  setThemeMode(value);
                }
              }}
              aria-label="Color theme"
              sx={segmentedGroupStyle}
            >
              <ToggleButton value="dark" data-theme-option="dark">
                <Moon size={14} strokeWidth={1.85} aria-hidden="true" />
                Dark
              </ToggleButton>
              <ToggleButton value="light" data-theme-option="light">
                <Sun size={14} strokeWidth={1.85} aria-hidden="true" />
                Light
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>

          <Box>
            <Typography component="span" sx={sectionLabelStyle}>
              Board Palette
            </Typography>
            <Box
              role="group"
              aria-label="Board palette"
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 1,
              }}
            >
              {BOARD_THEMES.map((palette) => {
                const isSelected = boardTheme === palette.id;
                return (
                  <Box
                    key={palette.id}
                    component="button"
                    type="button"
                    onClick={() => setBoardTheme(palette.id)}
                    aria-pressed={isSelected}
                    data-board-theme-option={palette.id}
                    sx={{
                      position: "relative",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 0.875,
                      p: 1,
                      borderRadius: "var(--radius-md)",
                      border: isSelected
                        ? "1px solid var(--accent-primary)"
                        : "1px solid var(--border-subtle)",
                      bgcolor: isSelected
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                      color: isSelected
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                      fontFamily: "var(--font-sans)",
                      cursor: "pointer",
                      transition:
                        "background-color 140ms ease, border-color 140ms ease, color 140ms ease",
                      "&:hover": {
                        bgcolor: isSelected
                          ? "var(--accent-soft-hover)"
                          : "var(--bg-surface-hover)",
                        borderColor: isSelected
                          ? "var(--accent-primary)"
                          : "var(--border-strong)",
                        color: "var(--text-primary)",
                      },
                      "&:focus-visible": {
                        outline: "2px solid var(--focus-ring)",
                        outlineOffset: "2px",
                      },
                    }}
                  >
                    {isSelected && (
                      <Box
                        component="span"
                        aria-hidden="true"
                        sx={{
                          position: "absolute",
                          top: 5,
                          right: 5,
                          width: 15,
                          height: 15,
                          borderRadius: "50%",
                          bgcolor: "var(--accent-primary)",
                          color: "#FFFFFF",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Check size={10} strokeWidth={2.75} />
                      </Box>
                    )}

                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 38,
                        height: 38,
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gridTemplateRows: "1fr 1fr",
                        borderRadius: "6px",
                        overflow: "hidden",
                        border: "1px solid rgba(0, 0, 0, 0.18)",
                        boxShadow: "0 2px 6px rgba(0, 0, 0, 0.16)",
                        flexShrink: 0,
                      }}
                    >
                      <Box sx={{ bgcolor: palette.light }} />
                      <Box sx={{ bgcolor: palette.dark }} />
                      <Box sx={{ bgcolor: palette.dark }} />
                      <Box sx={{ bgcolor: palette.light }} />
                    </Box>

                    <Typography
                      component="span"
                      sx={{
                        fontSize: "0.7rem",
                        fontWeight: isSelected ? 600 : 500,
                        lineHeight: 1.2,
                        textAlign: "center",
                        color: "inherit",
                      }}
                    >
                      {palette.name}
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          </Box>
        </Box>

        <Box
          sx={{
            px: 1.25,
            py: 1,
            borderTop: "1px solid var(--border-subtle)",
            display: "flex",
            flexDirection: "column",
            gap: 0.25,
          }}
        >
          {toggles.map((item) => (
            <Box
              key={item.id}
              component="label"
              htmlFor={`pref-toggle-${item.id}`}
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                px: 1,
                py: 0.8,
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                userSelect: "none",
                transition: "background-color 130ms ease",
                "&:hover": {
                  bgcolor: "var(--bg-surface-hover)",
                },
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    fontSize: "0.8125rem",
                    fontWeight: 500,
                    lineHeight: 1.25,
                    color: "var(--text-primary)",
                  }}
                >
                  {item.label}
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    display: "block",
                    fontSize: "0.71875rem",
                    lineHeight: 1.3,
                    color: "var(--text-muted)",
                  }}
                >
                  {item.description}
                </Typography>
              </Box>
              <Switch
                id={`pref-toggle-${item.id}`}
                size="small"
                checked={item.checked}
                onChange={(event) => item.onChange(event.target.checked)}
                slotProps={{
                  input: {
                    "aria-label": item.label,
                  },
                }}
                data-pref-toggle={item.id}
                sx={compactSwitchStyle}
              />
            </Box>
          ))}
        </Box>

        <Box
          sx={{
            p: 1.25,
            borderTop: "1px solid var(--border-subtle)",
            bgcolor: "var(--bg-surface)",
          }}
        >
          <Box
            component="button"
            type="button"
            onClick={handleOpenShortcuts}
            data-action="open-shortcuts"
            sx={{
              width: "100%",
              height: 34,
              px: 1.25,
              borderRadius: "var(--radius-sm)",
              border: "1px solid transparent",
              bgcolor: "transparent",
              color: "var(--text-primary)",
              fontFamily: "var(--font-sans)",
              fontSize: "0.8125rem",
              fontWeight: 500,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              cursor: "pointer",
              transition:
                "background-color 130ms ease, border-color 130ms ease",
              "&:hover": {
                bgcolor: "var(--bg-surface-hover)",
                borderColor: "var(--border-subtle)",
              },
              "&:focus-visible": {
                outline: "2px solid var(--focus-ring)",
                outlineOffset: "2px",
              },
            }}
          >
            <Box
              component="span"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 1,
              }}
            >
              <Keyboard
                size={15}
                strokeWidth={1.8}
                aria-hidden="true"
                style={{ color: "var(--text-secondary)" }}
              />
              <span>Keyboard Shortcuts</span>
            </Box>
            <Box
              component="kbd"
              sx={{
                minWidth: 22,
                height: 20,
                px: 0.75,
                borderRadius: "4px",
                border: "1px solid var(--border-strong)",
                bgcolor: "var(--bg-surface-elevated)",
                color: "var(--text-secondary)",
                fontFamily: "var(--font-mono)",
                fontSize: "0.71875rem",
                fontWeight: 600,
                lineHeight: 1,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ?
            </Box>
          </Box>
        </Box>
      </Popover>
    </>
  );
};

export default AppearancePopover;
