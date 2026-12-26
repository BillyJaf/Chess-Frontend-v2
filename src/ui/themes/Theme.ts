import { createTheme, type Theme } from "@mui/material/styles";

export type AppThemeMode = "dark" | "light";

export function createAppTheme(mode: AppThemeMode): Theme {
  const isLight = mode === "light";

  return createTheme({
    palette: {
      mode,
      primary: isLight
        ? {
            main: "#248554",
            light: "#2F9E66",
            dark: "#1E7046",
            contrastText: "#FFFFFF",
          }
        : {
            main: "#2F9E66",
            light: "#36B374",
            dark: "#247D50",
            contrastText: "#FFFFFF",
          },
      error: {
        main: isLight ? "#DC2626" : "#EF4444",
      },
      background: isLight
        ? {
            default: "#F4F1EA",
            paper: "#FBFAF6",
          }
        : {
            default: "#111318",
            paper: "#191C24",
          },
      text: isLight
        ? {
            primary: "#1C1917",
            secondary: "#57534E",
            disabled: "#78716C",
          }
        : {
            primary: "#F3F4F6",
            secondary: "#9CA3AF",
            disabled: "#6B7280",
          },
      divider: isLight ? "rgba(28, 25, 23, 0.1)" : "rgba(255, 255, 255, 0.08)",
      action: isLight
        ? {
            hover: "#EEE9DE",
            selected: "rgba(36, 133, 84, 0.12)",
          }
        : {
            hover: "#2A2F3D",
            selected: "rgba(47, 158, 102, 0.16)",
          },
    },
    shape: {
      borderRadius: 10,
    },
    typography: {
      fontFamily: `'Inter', system-ui, sans-serif`,
      button: {
        textTransform: "none",
        fontWeight: 500,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: "var(--bg-canvas)",
            color: "var(--text-primary)",
            fontFamily: "var(--font-sans)",
          },
        },
      },
      MuiButtonBase: {
        styleOverrides: {
          root: {
            "&:focus-visible": {
              outline: "2px solid var(--focus-ring)",
              outlineOffset: "2px",
              zIndex: 2,
            },
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 500,
          },
          containedPrimary: {
            "&:hover": {
              backgroundColor: "var(--accent-primary-hover)",
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            "&:hover": {
              backgroundColor: "var(--bg-surface-hover)",
            },
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 500,
            borderColor: "var(--border-strong)",
            color: "var(--text-secondary)",
            "&:hover": {
              backgroundColor: "var(--bg-surface-hover)",
            },
            "&.Mui-selected": {
              backgroundColor: "var(--accent-soft)",
              color: "var(--text-primary)",
              borderColor: "var(--accent-primary)",
              "&:hover": {
                backgroundColor: "var(--accent-soft-hover)",
              },
            },
          },
        },
      },
      MuiToggleButtonGroup: {
        styleOverrides: {
          grouped: {
            "&.Mui-selected": {
              borderColor: "var(--accent-primary)",
              zIndex: 1,
            },
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
            backgroundColor: "var(--bg-surface)",
            color: "var(--text-primary)",
            borderBottom: "1px solid var(--border-subtle)",
            boxShadow: "none",
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: "var(--bg-surface)",
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: "var(--border-strong)",
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: "var(--text-secondary)",
            },
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: "var(--bg-surface-elevated)",
            color: "var(--text-primary)",
            border: "1px solid var(--border-strong)",
            boxShadow: "var(--shadow-surface)",
          },
          arrow: {
            color: "var(--bg-surface-elevated)",
          },
        },
      },
    },
  });
}

const defaultTheme = createAppTheme("dark");

export default defaultTheme;
