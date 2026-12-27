import React from "react";
import { Box, Dialog, IconButton, Typography } from "@mui/material";
import { Keyboard, X } from "lucide-react";

interface ShortcutItem {
  keys: readonly string[];
  description: string;
}

interface ShortcutGroup {
  title: string;
  items: readonly ShortcutItem[];
}

const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: "Move Replay",
    items: [
      { keys: ["←"], description: "Step to previous move" },
      { keys: ["→"], description: "Step to next move" },
      { keys: ["Home"], description: "Jump to starting position" },
      { keys: ["End"], description: "Jump to latest / live move" },
    ],
  },
  {
    title: "Gameplay",
    items: [
      { keys: ["F"], description: "Flip board orientation" },
      { keys: ["Z"], description: "Undo last turn" },
      { keys: ["H"], description: "Toggle best move hint" },
      { keys: ["N"], description: "Open New Game dialog" },
    ],
  },
  {
    title: "Board & Dialogs",
    items: [
      { keys: ["Q", "R", "B", "N"], description: "Choose promotion piece" },
      { keys: ["Esc"], description: "Cancel selection, hint, or close modal" },
      { keys: ["?"], description: "Open keyboard shortcuts" },
    ],
  },
];

const dialogBackdropStyle = {
  backgroundColor: "var(--backdrop-scrim)",
  backdropFilter: "blur(4px)",
};

const dialogPaperStyle = {
  width: "100%",
  maxWidth: 424,
  maxHeight: "calc(100vh - 32px)",
  m: 2,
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

export interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth={false}
      aria-labelledby="shortcuts-dialog-title"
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
          px: 2.75,
          py: 1.875,
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}
        data-shortcuts-modal="true"
      >
        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1.25 }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 28,
              height: 28,
              borderRadius: "var(--radius-sm)",
              bgcolor: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
              color: "var(--text-secondary)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Keyboard size={15} strokeWidth={1.85} />
          </Box>
          <Typography
            id="shortcuts-dialog-title"
            variant="h6"
            component="h2"
            sx={{
              fontSize: "1rem",
              fontWeight: 600,
              letterSpacing: "-0.015em",
              lineHeight: 1.2,
              color: "var(--text-primary)",
            }}
          >
            Keyboard Shortcuts
          </Typography>
        </Box>
        <IconButton
          aria-label="Close"
          onClick={onClose}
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
          px: 2.75,
          py: 2.25,
          display: "flex",
          flexDirection: "column",
          gap: 2.25,
          overflowY: "auto",
        }}
      >
        {SHORTCUT_GROUPS.map((group) => (
          <Box key={group.title}>
            <Typography
              component="h3"
              sx={{
                fontSize: "0.7rem",
                fontWeight: 600,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "var(--text-secondary)",
                mb: 1,
              }}
            >
              {group.title}
            </Typography>
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--border-subtle)",
                bgcolor: "var(--bg-surface)",
                overflow: "hidden",
              }}
            >
              {group.items.map((item, idx) => (
                <Box
                  key={item.description}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.5,
                    px: 1.5,
                    py: 1,
                    borderTop:
                      idx > 0 ? "1px solid var(--border-subtle)" : "none",
                  }}
                >
                  <Typography
                    component="span"
                    sx={{
                      fontSize: "0.8125rem",
                      fontWeight: 500,
                      color: "var(--text-primary)",
                      lineHeight: 1.3,
                    }}
                  >
                    {item.description}
                  </Typography>
                  <Box
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.5,
                      flexShrink: 0,
                    }}
                  >
                    {item.keys.map((keyLabel) => (
                      <Box
                        key={keyLabel}
                        component="kbd"
                        sx={{
                          minWidth: 24,
                          height: 22,
                          px: 0.875,
                          borderRadius: "5px",
                          border: "1px solid var(--border-strong)",
                          bgcolor: "var(--bg-surface-elevated)",
                          color: "var(--text-primary)",
                          boxShadow: "inset 0 -1px 0 var(--border-subtle)",
                          fontFamily: "var(--font-mono)",
                          fontSize: "0.71875rem",
                          fontWeight: 600,
                          lineHeight: 1,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {keyLabel}
                      </Box>
                    ))}
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>

      <Box
        sx={{
          px: 2.75,
          py: 1.375,
          borderTop: "1px solid var(--border-subtle)",
          bgcolor: "var(--bg-surface)",
          flexShrink: 0,
        }}
      >
        <Typography
          component="p"
          sx={{
            m: 0,
            fontSize: "0.75rem",
            color: "var(--text-muted)",
            lineHeight: 1.4,
          }}
        >
          Shortcuts pause automatically while typing in text fields or when a
          dialog is open.
        </Typography>
      </Box>
    </Dialog>
  );
};

export default ShortcutsModal;
