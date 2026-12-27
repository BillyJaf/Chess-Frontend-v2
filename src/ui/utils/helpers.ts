import type { PlayerColour } from "../types/types";

const PIECE_NAMES: Record<string, string> = {
  P: "White Pawn",
  N: "White Knight",
  B: "White Bishop",
  R: "White Rook",
  Q: "White Queen",
  K: "White King",
  p: "Black Pawn",
  n: "Black Knight",
  b: "Black Bishop",
  r: "Black Rook",
  q: "Black Queen",
  k: "Black King",
};

const PIECE_FILES: Record<string, string> = {
  P: "wP",
  N: "wN",
  B: "wB",
  R: "wR",
  Q: "wQ",
  K: "wK",
  p: "bP",
  n: "bN",
  b: "bB",
  r: "bR",
  q: "bQ",
  k: "bK",
};

export const assetUrl = (relativePath: string): string => {
  return `${import.meta.env.BASE_URL}${relativePath.replace(/^\/+/, "")}`;
};

export const pieceImagePath = (piece: string): string | null => {
  const fileName = PIECE_FILES[piece];
  if (!fileName) {
    return null;
  }
  return assetUrl(`assets/pieces/${fileName}.svg`);
};

export const pieceLabel = (piece: string): string => {
  return PIECE_NAMES[piece] ?? "";
};

export const pieceGroupLabel = (piece: string, count: number): string => {
  const label = pieceLabel(piece);
  if (!label || count <= 0) {
    return "";
  }
  return `${count} ${label}${count === 1 ? "" : "s"}`;
};

export const fenStringToVisualFen = (
  fen: string,
  playerColour: PlayerColour,
): string => {
  return fenGameToVisualFen(fen.split(" ")[0], playerColour);
};

const fenGameToVisualFen = (
  fenGame: string,
  playerColour: PlayerColour,
): string => {
  let visualGame = fenGame
    .replace(/\//g, "")
    .replace(/\d/g, (digit) => "X".repeat(Number(digit)));
  if (playerColour === "Black") {
    visualGame = visualGame.split("").reverse().join("");
  }
  return visualGame;
};

export const ranksAndFiles = (playerColour: PlayerColour): string[] => {
  if (playerColour === "White") {
    return [
      "a8",
      "b8",
      "c8",
      "d8",
      "e8",
      "f8",
      "g8",
      "h8",
      "a7",
      "b7",
      "c7",
      "d7",
      "e7",
      "f7",
      "g7",
      "h7",
      "a6",
      "b6",
      "c6",
      "d6",
      "e6",
      "f6",
      "g6",
      "h6",
      "a5",
      "b5",
      "c5",
      "d5",
      "e5",
      "f5",
      "g5",
      "h5",
      "a4",
      "b4",
      "c4",
      "d4",
      "e4",
      "f4",
      "g4",
      "h4",
      "a3",
      "b3",
      "c3",
      "d3",
      "e3",
      "f3",
      "g3",
      "h3",
      "a2",
      "b2",
      "c2",
      "d2",
      "e2",
      "f2",
      "g2",
      "h2",
      "a1",
      "b1",
      "c1",
      "d1",
      "e1",
      "f1",
      "g1",
      "h1",
    ];
  } else {
    return [
      "h1",
      "g1",
      "f1",
      "e1",
      "d1",
      "c1",
      "b1",
      "a1",
      "h2",
      "g2",
      "f2",
      "e2",
      "d2",
      "c2",
      "b2",
      "a2",
      "h3",
      "g3",
      "f3",
      "e3",
      "d3",
      "c3",
      "b3",
      "a3",
      "h4",
      "g4",
      "f4",
      "e4",
      "d4",
      "c4",
      "b4",
      "a4",
      "h5",
      "g5",
      "f5",
      "e5",
      "d5",
      "c5",
      "b5",
      "a5",
      "h6",
      "g6",
      "f6",
      "e6",
      "d6",
      "c6",
      "b6",
      "a6",
      "h7",
      "g7",
      "f7",
      "e7",
      "d7",
      "c7",
      "b7",
      "a7",
      "h8",
      "g8",
      "f8",
      "e8",
      "d8",
      "c8",
      "b8",
      "a8",
    ];
  }
};
