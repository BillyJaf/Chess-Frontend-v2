import {
  Box,
  Button,
  CircularProgress,
  Collapse,
  Dialog,
  IconButton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { ChevronDown, ClipboardPaste, Eraser, Shuffle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { validateFEN } from "../../../../api/client";
import { validateFenResponseToUIValidFen } from "../../../../api/converters";
import type { BotModel } from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { BOT_MODEL_OPTIONS, startingPosition } from "../../../utils/constants";
import { formatApiError } from "../../../utils/makeBotMove";
import {
  findMatchingPreset,
  isStandardOrBlankFen,
  POSITION_PRESETS,
  resolvePlayerColour,
  type PlayerColourChoice,
} from "../../../utils/presets";
import FenMiniPreview from "./FenMiniPreview";

const dialogBackdropStyle = {
  backgroundColor: "var(--backdrop-scrim)",
  backdropFilter: "blur(4px)",
};

const dialogPaperStyle = {
  width: "100%",
  maxWidth: 468,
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

const sectionLabelStyle = {
  display: "block",
  fontSize: "0.75rem",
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
    minHeight: { xs: 36, sm: "auto" },
    py: 0.875,
    px: { xs: 0.75, sm: 1.25 },
    fontSize: { xs: "0.8125rem", sm: "0.875rem" },
    fontWeight: 500,
    lineHeight: 1.25,
    whiteSpace: "nowrap",
    color: "var(--text-secondary)",
    backgroundColor: "transparent",
    gap: { xs: 0.5, sm: 0.875 },
    "& svg": {
      flexShrink: 0,
    },
    "@media (max-width: 359px)": {
      px: 0.5,
    },
    "@media (pointer: coarse)": {
      minHeight: 36,
    },
    transition:
      "background-color 150ms ease, color 150ms ease, border-color 150ms ease",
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
    "&.Mui-disabled": {
      opacity: 0.5,
    },
  },
};

interface ModalOpen {
  modalOpen: boolean;
  setModalOpen: (modalOpen: boolean) => void;
}

const POSITION_TOOLS_PANEL_ID = "new-game-starting-position-tools";

const NewGameModal: React.FC<ModalOpen> = ({
  modalOpen,
  setModalOpen,
}: ModalOpen) => {
  const {
    playerColour,
    botModel,
    initialFen,
    startNewGame,
    reportBackendHealthy,
    reportBackendError,
  } = useGameSettings();

  const initialDraftFen = initialFen === startingPosition ? "" : initialFen;
  const hasCustomInitialPosition = initialFen !== startingPosition;

  const [selectedColour, setSelectedColour] =
    useState<PlayerColourChoice>(playerColour);
  const [selectedModel, setSelectedModel] = useState<BotModel>(botModel);
  const [customFEN, setCustomFEN] = useState<string>(initialDraftFen);
  const [positionToolsOpen, setPositionToolsOpen] = useState<boolean>(
    hasCustomInitialPosition,
  );
  const [validatingFEN, setValidatingFEN] = useState<boolean>(false);
  const [fenError, setFenError] = useState<string | null>(null);
  const [prevModalOpen, setPrevModalOpen] = useState<boolean>(modalOpen);
  const validateAbortRef = useRef<AbortController | null>(null);

  // Sync form controls to active game settings whenever the modal opens.
  if (modalOpen !== prevModalOpen) {
    setPrevModalOpen(modalOpen);
    if (modalOpen) {
      setSelectedColour(playerColour);
      setSelectedModel(botModel);
      setCustomFEN(initialDraftFen);
      setFenError(null);
      setValidatingFEN(false);
      setPositionToolsOpen(hasCustomInitialPosition);
    }
  }

  useEffect(() => {
    return () => {
      validateAbortRef.current?.abort();
      validateAbortRef.current = null;
    };
  }, [modalOpen]);

  const handleClose = () => {
    validateAbortRef.current?.abort();
    validateAbortRef.current = null;
    setValidatingFEN(false);
    setFenError(null);
    setSelectedColour(playerColour);
    setSelectedModel(botModel);
    setCustomFEN(initialFen === startingPosition ? "" : initialFen);
    setModalOpen(false);
  };

  const handleSelectPreset = (presetId: string, presetFen: string) => {
    setCustomFEN(presetId === "standard" ? "" : presetFen);
    if (fenError !== null) {
      setFenError(null);
    }
  };

  const handlePasteFen = async () => {
    if (validatingFEN) {
      return;
    }
    if (!navigator.clipboard?.readText) {
      setFenError("Clipboard paste is unavailable. Paste with Ctrl+V / Cmd+V.");
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const trimmed = text.trim();
      if (trimmed) {
        setCustomFEN(trimmed);
        setFenError(null);
      }
    } catch {
      setFenError("Clipboard access denied. Paste with Ctrl+V / Cmd+V.");
    }
  };

  const handleClearFen = () => {
    if (validatingFEN) {
      return;
    }
    setCustomFEN("");
    setFenError(null);
  };

  const handleStartGame = async () => {
    validateAbortRef.current?.abort();
    validateAbortRef.current = null;
    setFenError(null);

    const resolvedColour = resolvePlayerColour(selectedColour);

    // Skip POST /validate_fen when blank or standard starting position for instant starts.
    if (isStandardOrBlankFen(customFEN)) {
      startNewGame({
        playerColour: resolvedColour,
        botModel: selectedModel,
        initialFen: startingPosition,
      });
      setModalOpen(false);
      return;
    }

    const trimmedFen = customFEN.trim();
    const controller = new AbortController();
    validateAbortRef.current = controller;
    setValidatingFEN(true);

    try {
      const validateFenResponse = await validateFEN(
        trimmedFen,
        controller.signal,
      );
      if (controller.signal.aborted) {
        return;
      }
      reportBackendHealthy();
      const uiValidFen = validateFenResponseToUIValidFen(validateFenResponse);
      if (uiValidFen.valid) {
        setFenError(null);
        startNewGame({
          playerColour: resolvedColour,
          botModel: selectedModel,
          initialFen: trimmedFen,
        });
        setModalOpen(false);
      } else {
        setFenError(uiValidFen.error ?? "Invalid FEN string");
      }
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      reportBackendError(err);
      setFenError(formatApiError(err));
    } finally {
      if (validateAbortRef.current === controller) {
        validateAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setValidatingFEN(false);
      }
    }
  };

  const activeBotOption =
    BOT_MODEL_OPTIONS.find((option) => option.value === selectedModel) ??
    BOT_MODEL_OPTIONS[1];

  const matchingPreset = findMatchingPreset(customFEN);
  const positionBadgeLabel = matchingPreset ? matchingPreset.label : "Custom";
  const hasDraftFen = customFEN.trim() !== "";
  const helperCaption =
    fenError ??
    (matchingPreset && matchingPreset.id !== "standard"
      ? matchingPreset.description
      : "Leave blank for standard starting position.");

  return (
    <Dialog
      open={modalOpen}
      onClose={handleClose}
      maxWidth={false}
      aria-labelledby="new-game-dialog-title"
      slotProps={{
        backdrop: { sx: dialogBackdropStyle },
        paper: { sx: dialogPaperStyle },
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: { xs: 2, sm: 3 },
          py: 2,
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}
      >
        <Typography
          id="new-game-dialog-title"
          variant="h6"
          component="h2"
          sx={{
            fontSize: "1.0625rem",
            fontWeight: 600,
            letterSpacing: "-0.015em",
            lineHeight: 1.2,
          }}
        >
          New Game
        </Typography>
        <IconButton
          aria-label="Close"
          onClick={handleClose}
          size="small"
          sx={{
            color: "var(--text-secondary)",
            borderRadius: "var(--radius-sm)",
            p: 0.75,
            "&:hover": {
              color: "var(--text-primary)",
              bgcolor: "var(--bg-surface-hover)",
            },
          }}
        >
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </Box>

      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          pt: 2.25,
          pb: 2.75,
          display: "flex",
          flexDirection: "column",
          gap: 2.25,
          overflowY: "auto",
          "& > *": {
            flexShrink: 0,
          },
        }}
      >
        <Box>
          <Typography component="span" sx={sectionLabelStyle}>
            Play As
          </Typography>
          <ToggleButtonGroup
            fullWidth
            color="primary"
            value={selectedColour}
            exclusive
            onChange={(_, value: PlayerColourChoice | null) => {
              if (value !== null) {
                setSelectedColour(value);
              }
            }}
            aria-label="Player colour"
            disabled={validatingFEN}
            sx={segmentedGroupStyle}
          >
            <ToggleButton value="White" data-colour-choice="White">
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  bgcolor: "#F3F4F6",
                  border: "1px solid var(--swatch-white-border)",
                  flexShrink: 0,
                }}
              />
              White
            </ToggleButton>
            <ToggleButton value="Random" data-colour-choice="Random">
              <Shuffle size={14} strokeWidth={1.9} aria-hidden="true" />
              Random
            </ToggleButton>
            <ToggleButton value="Black" data-colour-choice="Black">
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  bgcolor: "#111318",
                  border: "1px solid var(--swatch-black-border)",
                  flexShrink: 0,
                }}
              />
              Black
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        <Box>
          <Typography component="span" sx={sectionLabelStyle}>
            Bot Difficulty
          </Typography>
          <ToggleButtonGroup
            fullWidth
            color="primary"
            value={selectedModel}
            exclusive
            onChange={(_, value: BotModel | null) => {
              if (value !== null) {
                setSelectedModel(value);
              }
            }}
            aria-label="Bot difficulty"
            disabled={validatingFEN}
            sx={segmentedGroupStyle}
          >
            {BOT_MODEL_OPTIONS.map(({ value, label }) => (
              <ToggleButton key={value} value={value}>
                {label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Typography
            variant="body2"
            sx={{
              mt: 0.875,
              minHeight: "2.8em",
              fontSize: "0.78125rem",
              lineHeight: 1.45,
              color: "var(--text-secondary)",
              whiteSpace: "pre-line",
            }}
          >
            {activeBotOption.description}
          </Typography>
        </Box>

        <Box
          sx={{
            bgcolor: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "var(--radius-md)",
            overflow: "hidden",
          }}
        >
          <Box
            component="button"
            type="button"
            aria-expanded={positionToolsOpen}
            aria-controls={POSITION_TOOLS_PANEL_ID}
            onClick={() => setPositionToolsOpen((prev) => !prev)}
            data-position-toggle="true"
            sx={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              px: { xs: 1.25, sm: 1.5 },
              py: 1.125,
              border: 0,
              bgcolor: "transparent",
              color: "var(--text-primary)",
              fontFamily: "var(--font-sans)",
              textAlign: "left",
              cursor: "pointer",
              transition: "background-color 140ms ease",
              "&:hover": {
                bgcolor: "var(--surface-stripe-hover)",
              },
              "&:focus-visible": {
                outline: "2px solid var(--focus-ring)",
                outlineOffset: "-2px",
              },
            }}
          >
            <Box
              component="span"
              sx={{
                fontSize: "0.75rem",
                fontWeight: 600,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "var(--text-secondary)",
              }}
            >
              Starting Position
            </Box>
            <Box
              component="span"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.875,
                flexShrink: 0,
              }}
            >
              <Box
                component="span"
                sx={{
                  px: 1,
                  py: 0.25,
                  borderRadius: "999px",
                  fontSize: "0.6875rem",
                  fontWeight: 600,
                  lineHeight: 1.3,
                  whiteSpace: "nowrap",
                  bgcolor:
                    matchingPreset?.id === "standard"
                      ? "var(--bg-surface-elevated)"
                      : "var(--accent-soft)",
                  color:
                    matchingPreset?.id === "standard"
                      ? "var(--text-secondary)"
                      : "var(--accent-text)",
                  border:
                    matchingPreset?.id === "standard"
                      ? "1px solid var(--border-subtle)"
                      : "1px solid var(--accent-border)",
                }}
              >
                {positionBadgeLabel}
              </Box>
              <ChevronDown
                size={15}
                strokeWidth={2}
                aria-hidden="true"
                style={{
                  color: "var(--text-secondary)",
                  transform: positionToolsOpen ? "rotate(180deg)" : "none",
                  transition: "transform 160ms ease",
                }}
              />
            </Box>
          </Box>

          <Collapse in={positionToolsOpen} id={POSITION_TOOLS_PANEL_ID}>
            <Box
              sx={{
                px: 1.5,
                pb: 1.5,
                pt: 0.5,
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                gap: 1.375,
              }}
            >
              <Box
                role="group"
                aria-label="Starting position presets"
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 0.75,
                  pt: 0.5,
                }}
              >
                {POSITION_PRESETS.map((preset) => {
                  const isActive = matchingPreset?.id === preset.id;
                  return (
                    <Box
                      key={preset.id}
                      component="button"
                      type="button"
                      disabled={validatingFEN}
                      onClick={() => handleSelectPreset(preset.id, preset.fen)}
                      aria-pressed={isActive}
                      data-preset-id={preset.id}
                      data-preset-active={isActive ? "true" : "false"}
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: { xs: 36, sm: 27 },
                        px: { xs: 1.375, sm: 1.125 },
                        borderRadius: "999px",
                        "@media (pointer: coarse)": {
                          minHeight: 36,
                        },
                        border: isActive
                          ? "1px solid var(--accent-border)"
                          : "1px solid var(--border-subtle)",
                        bgcolor: isActive
                          ? "var(--accent-soft)"
                          : "var(--bg-surface-elevated)",
                        color: isActive
                          ? "var(--text-primary)"
                          : "var(--text-secondary)",
                        fontFamily: "var(--font-sans)",
                        fontSize: "0.75rem",
                        fontWeight: isActive ? 600 : 500,
                        lineHeight: 1,
                        cursor: validatingFEN ? "not-allowed" : "pointer",
                        opacity: validatingFEN ? 0.5 : 1,
                        transition:
                          "background-color 140ms ease, border-color 140ms ease, color 140ms ease",
                        "&:hover:not(:disabled)": {
                          bgcolor: isActive
                            ? "var(--accent-soft-hover)"
                            : "var(--bg-surface-hover)",
                          borderColor: isActive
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
                      {preset.label}
                    </Box>
                  );
                })}
              </Box>

              <Box
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  alignItems: { xs: "center", sm: "flex-start" },
                  gap: 1.5,
                }}
              >
                <FenMiniPreview
                  fen={customFEN}
                  orientation={selectedColour === "Black" ? "Black" : "White"}
                />

                <Box
                  sx={{
                    flex: 1,
                    width: "100%",
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: 0.875,
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1,
                    }}
                  >
                    <Box
                      component="label"
                      htmlFor="outlined-FenSelector"
                      sx={{
                        fontSize: "0.71875rem",
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                      }}
                    >
                      FEN String
                    </Box>
                    <Box
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.625,
                      }}
                    >
                      <Box
                        component="button"
                        type="button"
                        disabled={validatingFEN}
                        onClick={handlePasteFen}
                        data-action="paste-fen"
                        sx={{
                          minHeight: { xs: 36, sm: 24 },
                          px: { xs: 1.125, sm: 0.875 },
                          borderRadius: "var(--radius-sm)",
                          "@media (pointer: coarse)": {
                            minHeight: 36,
                          },
                          border: "1px solid var(--border-subtle)",
                          bgcolor: "var(--bg-surface-elevated)",
                          color: "var(--text-secondary)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 0.5,
                          fontFamily: "var(--font-sans)",
                          fontSize: "0.71875rem",
                          fontWeight: 500,
                          lineHeight: 1,
                          cursor: validatingFEN ? "not-allowed" : "pointer",
                          opacity: validatingFEN ? 0.5 : 1,
                          transition:
                            "background-color 140ms ease, border-color 140ms ease, color 140ms ease",
                          "&:hover:not(:disabled)": {
                            bgcolor: "var(--bg-surface-hover)",
                            borderColor: "var(--border-strong)",
                            color: "var(--text-primary)",
                          },
                          "&:focus-visible": {
                            outline: "2px solid var(--focus-ring)",
                            outlineOffset: "1px",
                          },
                        }}
                      >
                        <ClipboardPaste
                          size={12}
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        <span>Paste</span>
                      </Box>
                      <Box
                        component="button"
                        type="button"
                        disabled={validatingFEN || !hasDraftFen}
                        onClick={handleClearFen}
                        data-action="clear-fen"
                        sx={{
                          minHeight: { xs: 36, sm: 24 },
                          px: { xs: 1.125, sm: 0.875 },
                          borderRadius: "var(--radius-sm)",
                          "@media (pointer: coarse)": {
                            minHeight: 36,
                          },
                          border: "1px solid var(--border-subtle)",
                          bgcolor: "var(--bg-surface-elevated)",
                          color: "var(--text-secondary)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 0.5,
                          fontFamily: "var(--font-sans)",
                          fontSize: "0.71875rem",
                          fontWeight: 500,
                          lineHeight: 1,
                          cursor:
                            validatingFEN || !hasDraftFen
                              ? "not-allowed"
                              : "pointer",
                          opacity: validatingFEN || !hasDraftFen ? 0.4 : 1,
                          transition:
                            "background-color 140ms ease, border-color 140ms ease, color 140ms ease",
                          "&:hover:not(:disabled)": {
                            bgcolor: "var(--bg-surface-hover)",
                            borderColor: "var(--border-strong)",
                            color: "var(--text-primary)",
                          },
                          "&:focus-visible": {
                            outline: "2px solid var(--focus-ring)",
                            outlineOffset: "1px",
                          },
                        }}
                      >
                        <Eraser
                          size={12}
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        <span>Clear</span>
                      </Box>
                    </Box>
                  </Box>

                  <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={3}
                    size="small"
                    error={fenError !== null}
                    id="outlined-FenSelector"
                    placeholder={startingPosition}
                    value={customFEN}
                    helperText={helperCaption}
                    onChange={(event) => {
                      setCustomFEN(event.target.value);
                      if (fenError !== null) {
                        setFenError(null);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !validatingFEN
                      ) {
                        event.preventDefault();
                        void handleStartGame();
                      }
                    }}
                    disabled={validatingFEN}
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        bgcolor: "var(--bg-canvas)",
                        borderRadius: "var(--radius-sm)",
                        p: 0,
                        "& .MuiOutlinedInput-notchedOutline": {
                          borderColor:
                            fenError !== null
                              ? "var(--status-danger)"
                              : "var(--border-subtle)",
                        },
                        "&:hover .MuiOutlinedInput-notchedOutline": {
                          borderColor:
                            fenError !== null
                              ? "var(--status-danger)"
                              : "var(--border-strong)",
                        },
                        "&.Mui-focused": {
                          boxShadow:
                            fenError !== null
                              ? "0 0 0 3px var(--danger-soft)"
                              : "0 0 0 3px var(--accent-soft)",
                        },
                        "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                          borderColor:
                            fenError !== null
                              ? "var(--status-danger)"
                              : "var(--accent-primary)",
                          borderWidth: "1px",
                        },
                      },
                      "& .MuiOutlinedInput-input": {
                        fontFamily: "var(--font-mono)",
                        fontSize: "0.75rem",
                        lineHeight: 1.45,
                        px: 1.125,
                        py: 0.875,
                        "&::placeholder": {
                          color: "var(--text-muted)",
                          opacity: 0.85,
                        },
                      },
                      "& .MuiFormHelperText-root": {
                        mx: 0,
                        mt: 0.625,
                        fontSize: "0.71875rem",
                        lineHeight: 1.35,
                        color:
                          fenError !== null
                            ? "var(--status-danger)"
                            : "var(--text-muted)",
                      },
                    }}
                  />
                </Box>
              </Box>
            </Box>
          </Collapse>
        </Box>

        <Button
          fullWidth
          variant="contained"
          onClick={handleStartGame}
          disabled={validatingFEN}
          data-action="start-game"
          sx={{
            height: 42,
            borderRadius: "var(--radius-sm)",
            fontSize: "0.9375rem",
            fontWeight: 600,
            letterSpacing: "-0.01em",
            boxShadow: "none",
            border: "1px solid var(--border-subtle)",
            gap: 1,
            "&:not(.Mui-disabled)": {
              bgcolor: "var(--accent-button-bg)",
            },
            "&:hover": {
              bgcolor: "var(--accent-button-hover)",
              boxShadow: "0 2px 12px var(--accent-soft-hover)",
            },
          }}
        >
          {validatingFEN && (
            <CircularProgress
              size={15}
              thickness={5}
              sx={{ color: "inherit" }}
              aria-hidden="true"
            />
          )}
          {validatingFEN ? "Validating FEN…" : "Start Game"}
        </Button>
      </Box>
    </Dialog>
  );
};

export default NewGameModal;
