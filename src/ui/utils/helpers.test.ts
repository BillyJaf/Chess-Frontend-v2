import { describe, expect, it } from "vitest";
import { startingPosition } from "./constants";
import {
  fenStringToVisualFen,
  pieceGroupLabel,
  pieceImagePath,
  pieceLabel,
  ranksAndFiles,
} from "./helpers";

describe("board helpers", () => {
  it("expands starting FEN to 64 visual squares for White and reverses for Black", () => {
    const white = fenStringToVisualFen(startingPosition, "White");
    const black = fenStringToVisualFen(startingPosition, "Black");

    expect(white).toHaveLength(64);
    expect(black).toHaveLength(64);
    expect(white.startsWith("rnbqkbnrpppppppp")).toBe(true);
    expect(white.endsWith("PPPPPPPPRNBQKBNR")).toBe(true);
    expect(black.startsWith("RNBKQBNRPPPPPPPP")).toBe(true);
    expect(black.endsWith("pppppppprnbkqbnr")).toBe(true);
  });

  it("aligns ranksAndFiles indices with fenStringToVisualFen for both perspectives", () => {
    const whiteSquares = ranksAndFiles("White");
    const blackSquares = ranksAndFiles("Black");
    const whiteVisual = fenStringToVisualFen(startingPosition, "White");
    const blackVisual = fenStringToVisualFen(startingPosition, "Black");

    expect(whiteSquares).toHaveLength(64);
    expect(blackSquares).toHaveLength(64);
    expect(whiteSquares[0]).toBe("a8");
    expect(whiteSquares[63]).toBe("h1");
    expect(blackSquares[0]).toBe("h1");
    expect(blackSquares[63]).toBe("a8");

    // White king sits on e1 regardless of board orientation.
    expect(whiteVisual[whiteSquares.indexOf("e1")]).toBe("K");
    expect(blackVisual[blackSquares.indexOf("e1")]).toBe("K");
  });

  it("resolves host-agnostic SVG piece image paths and accessible labels", () => {
    expect(pieceImagePath("P")).toBe("/assets/pieces/wP.svg");
    expect(pieceImagePath("Q")).toBe("/assets/pieces/wQ.svg");
    expect(pieceImagePath("K")).toBe("/assets/pieces/wK.svg");
    expect(pieceImagePath("n")).toBe("/assets/pieces/bN.svg");
    expect(pieceImagePath("b")).toBe("/assets/pieces/bB.svg");
    expect(pieceImagePath("r")).toBe("/assets/pieces/bR.svg");
    expect(pieceImagePath("X")).toBeNull();
    expect(pieceImagePath("")).toBeNull();
    expect(pieceLabel("K")).toBe("White King");
    expect(pieceLabel("p")).toBe("Black Pawn");
    expect(pieceLabel("X")).toBe("");
  });

  it("formats singular and plural captured piece group labels", () => {
    expect(pieceGroupLabel("P", 1)).toBe("1 White Pawn");
    expect(pieceGroupLabel("P", 3)).toBe("3 White Pawns");
    expect(pieceGroupLabel("q", 1)).toBe("1 Black Queen");
    expect(pieceGroupLabel("n", 2)).toBe("2 Black Knights");
    expect(pieceGroupLabel("P", 0)).toBe("");
    expect(pieceGroupLabel("P", -2)).toBe("");
    expect(pieceGroupLabel("X", 2)).toBe("");
  });
});
