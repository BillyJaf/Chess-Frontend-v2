import React, { useMemo } from "react";
import { Box, Typography } from "@mui/material";
import type { PlayerColour } from "../../../types/types";
import { pieceImagePath } from "../../../utils/helpers";
import { parseFenPlacement } from "../../../utils/presets";

export interface FenMiniPreviewProps {
  fen: string;
  orientation?: PlayerColour;
}

const EMPTY_SQUARES = Array.from({ length: 64 }, (_, index) => index);

const FenMiniPreview: React.FC<FenMiniPreviewProps> = ({
  fen,
  orientation = "White",
}) => {
  const parsed = useMemo(() => parseFenPlacement(fen), [fen]);

  const orderedSquares = useMemo(() => {
    if (!parsed.isValid || !parsed.squares) {
      return null;
    }
    return orientation === "Black"
      ? [...parsed.squares].reverse()
      : parsed.squares;
  }, [parsed, orientation]);

  const statusText = !parsed.isValid
    ? "Invalid placement"
    : parsed.activeColor === "Black"
      ? "Black to move"
      : parsed.activeColor === "White"
        ? "White to move"
        : "Position preview";

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 0.75,
        flexShrink: 0,
      }}
      data-fen-mini-preview="true"
      data-preview-valid={parsed.isValid ? "true" : "false"}
    >
      <Box
        role="img"
        aria-label={
          parsed.isValid
            ? `Starting position preview (${statusText})`
            : "Invalid FEN board placement"
        }
        sx={{
          position: "relative",
          width: 120,
          height: 120,
          display: "grid",
          gridTemplateColumns: "repeat(8, 1fr)",
          gridTemplateRows: "repeat(8, 1fr)",
          borderRadius: "var(--radius-sm)",
          overflow: "hidden",
          border: parsed.isValid
            ? "1px solid var(--border-strong)"
            : "1px solid rgba(239, 68, 68, 0.45)",
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.32)",
          userSelect: "none",
          flexShrink: 0,
        }}
      >
        {orderedSquares
          ? orderedSquares.map((piece, index) => {
              const row = Math.floor(index / 8);
              const col = index % 8;
              const isLight = (row + col) % 2 === 0;
              const imagePath = piece ? pieceImagePath(piece) : null;

              return (
                <Box
                  key={index}
                  sx={{
                    width: "100%",
                    height: "100%",
                    bgcolor: isLight ? "var(--sq-light)" : "var(--sq-dark)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {imagePath && (
                    <Box
                      component="img"
                      src={imagePath}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      sx={{
                        width: "88%",
                        height: "88%",
                        display: "block",
                        pointerEvents: "none",
                      }}
                    />
                  )}
                </Box>
              );
            })
          : EMPTY_SQUARES.map((index) => {
              const row = Math.floor(index / 8);
              const col = index % 8;
              const isLight = (row + col) % 2 === 0;
              return (
                <Box
                  key={index}
                  sx={{
                    width: "100%",
                    height: "100%",
                    bgcolor: isLight ? "var(--sq-light)" : "var(--sq-dark)",
                    opacity: 0.28,
                  }}
                />
              );
            })}

        {!parsed.isValid && (
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              p: 1,
              textAlign: "center",
              bgcolor: "rgba(17, 19, 24, 0.65)",
            }}
          >
            <Typography
              component="span"
              sx={{
                fontSize: "0.6875rem",
                fontWeight: 600,
                lineHeight: 1.25,
                color: "#FCA5A5",
              }}
            >
              Invalid FEN
            </Typography>
          </Box>
        )}
      </Box>

      <Box
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.625,
          minHeight: 16,
        }}
      >
        {parsed.isValid && parsed.activeColor !== null && (
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              bgcolor: parsed.activeColor === "White" ? "#F3F4F6" : "#111318",
              border:
                parsed.activeColor === "White"
                  ? "1px solid var(--swatch-white-border)"
                  : "1px solid var(--swatch-black-border)",
              flexShrink: 0,
            }}
          />
        )}
        <Typography
          component="span"
          sx={{
            fontSize: "0.6875rem",
            fontWeight: 500,
            lineHeight: 1.2,
            color: parsed.isValid
              ? "var(--text-secondary)"
              : "var(--status-danger)",
            whiteSpace: "nowrap",
          }}
        >
          {statusText}
        </Typography>
      </Box>
    </Box>
  );
};

export default FenMiniPreview;
