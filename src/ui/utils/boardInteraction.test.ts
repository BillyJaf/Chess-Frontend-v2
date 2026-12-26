import { describe, expect, it } from "vitest";
import type { LegalMoves } from "../types/types";
import {
  computePieceGlides,
  computePromotionAnchor,
  findLegalMoveForTarget,
  getCastlingRookMove,
  getLegalDestinationSquares,
  pointToSquare,
  squareToGridCoords,
} from "./boardInteraction";

describe("boardInteraction", () => {
  describe("squareToGridCoords and pointToSquare", () => {
    const boardRect = { left: 100, top: 50, width: 400, height: 400 }; // 50px per square

    it("maps squares to grid coordinates for both White and Black orientations", () => {
      expect(squareToGridCoords("a8", "White")).toEqual({ row: 0, col: 0 });
      expect(squareToGridCoords("h1", "White")).toEqual({ row: 7, col: 7 });
      expect(squareToGridCoords("e2", "White")).toEqual({ row: 6, col: 4 });

      expect(squareToGridCoords("h1", "Black")).toEqual({ row: 0, col: 0 });
      expect(squareToGridCoords("a8", "Black")).toEqual({ row: 7, col: 7 });
      expect(squareToGridCoords("e2", "Black")).toEqual({ row: 1, col: 3 });

      expect(squareToGridCoords("z9", "White")).toBeNull();
    });

    it("resolves pointer coordinates to squares respecting boardOrientation", () => {
      // Top-left tile center: (125, 75)
      expect(pointToSquare(125, 75, boardRect, "White")).toBe("a8");
      expect(pointToSquare(125, 75, boardRect, "Black")).toBe("h1");

      // Bottom-right tile center: (475, 425)
      expect(pointToSquare(475, 425, boardRect, "White")).toBe("h1");
      expect(pointToSquare(475, 425, boardRect, "Black")).toBe("a8");

      // e4 in White orientation: col=4 (x: 300..350), row=4 (y: 250..300)
      expect(pointToSquare(325, 275, boardRect, "White")).toBe("e4");
      // Same physical pixel in Black orientation: d5
      expect(pointToSquare(325, 275, boardRect, "Black")).toBe("d5");
    });

    it("returns null when pointer is outside board bounds or board has zero size", () => {
      expect(pointToSquare(99, 75, boardRect, "White")).toBeNull();
      expect(pointToSquare(500, 75, boardRect, "White")).toBeNull();
      expect(pointToSquare(125, 49, boardRect, "White")).toBeNull();
      expect(pointToSquare(125, 450, boardRect, "White")).toBeNull();
      expect(
        pointToSquare(
          125,
          75,
          { left: 0, top: 0, width: 0, height: 0 },
          "White",
        ),
      ).toBeNull();
    });
  });

  describe("getCastlingRookMove", () => {
    it("resolves rook transitions for all four castling moves including check/mate suffixes", () => {
      expect(getCastlingRookMove("e1g1", "O-O")).toEqual({
        from: "h1",
        to: "f1",
      });
      expect(getCastlingRookMove("e1c1", "O-O-O+")).toEqual({
        from: "a1",
        to: "d1",
      });
      expect(getCastlingRookMove("e8g8", "O-O#")).toEqual({
        from: "h8",
        to: "f8",
      });
      expect(getCastlingRookMove("e8c8", "O-O-O")).toEqual({
        from: "a8",
        to: "d8",
      });
    });

    it("returns null for non-castling moves", () => {
      expect(getCastlingRookMove("e1g1", "Kg1")).toBeNull();
      expect(getCastlingRookMove("e2e4", "e4")).toBeNull();
      expect(getCastlingRookMove(null, null)).toBeNull();
    });
  });

  describe("legal destination helpers", () => {
    const legalMoves: LegalMoves = {
      e7: [
        {
          endSquare: "e8q",
          resultingFEN: "f1",
          sanMove: "e8=Q",
          gameOver: null,
        },
        {
          endSquare: "e8r",
          resultingFEN: "f2",
          sanMove: "e8=R",
          gameOver: null,
        },
        {
          endSquare: "d8q",
          resultingFEN: "f3",
          sanMove: "exd8=Q",
          gameOver: null,
        },
      ],
      e2: [
        { endSquare: "e4", resultingFEN: "f4", sanMove: "e4", gameOver: null },
      ],
    };

    it("collects deduplicated legal target squares for selected piece", () => {
      expect(Array.from(getLegalDestinationSquares(legalMoves, "e7"))).toEqual([
        "e8",
        "d8",
      ]);
      expect(getLegalDestinationSquares(legalMoves, null).size).toBe(0);
    });

    it("finds matching legal move for standard and promotion targets", () => {
      expect(findLegalMoveForTarget(legalMoves, "e2", "e4")?.sanMove).toBe(
        "e4",
      );
      expect(findLegalMoveForTarget(legalMoves, "e7", "e8")?.endSquare).toBe(
        "e8q",
      );
      expect(findLegalMoveForTarget(legalMoves, "e2", "e5")).toBeUndefined();
    });
  });

  describe("computePieceGlides", () => {
    it("computes forward glide deltas for White and Black board orientations", () => {
      const whiteGlides = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 0, uciMove: null, sanMove: null },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
      );

      expect(whiteGlides.e4).toMatchObject({ dxSquares: 0, dySquares: 2 });

      const blackGlides = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "Black",
          entry: { ply: 0, uciMove: null, sanMove: null },
        },
        {
          gameId: 1,
          boardOrientation: "Black",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
      );

      expect(blackGlides.e4).toMatchObject({ dxSquares: 0, dySquares: -2 });
    });

    it("simultaneously glides king and rook on castling (forward and backward replay)", () => {
      const forwardCastle = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 7, uciMove: "g8f6", sanMove: "Nf6" },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 8, uciMove: "e1g1", sanMove: "O-O" },
        },
      );

      expect(forwardCastle.g1).toMatchObject({ dxSquares: -2, dySquares: 0 });
      expect(forwardCastle.f1).toMatchObject({ dxSquares: 2, dySquares: 0 });

      const reverseCastle = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 8, uciMove: "e1g1", sanMove: "O-O" },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 7, uciMove: "g8f6", sanMove: "Nf6" },
        },
      );

      expect(reverseCastle.e1).toMatchObject({ dxSquares: 2, dySquares: 0 });
      expect(reverseRookOrUndefined(reverseCastle.h1)).toMatchObject({
        dxSquares: -2,
        dySquares: 0,
      });
    });

    it("skips primary glide after drag-and-drop while still gliding castling rook", () => {
      const draggedPawn = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 0, uciMove: null, sanMove: null },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
        { gameId: 1, ply: 1, from: "e2", to: "e4" },
      );

      expect(draggedPawn).toEqual({});

      const draggedCastle = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 7, uciMove: "g8f6", sanMove: "Nf6" },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 8, uciMove: "e1c1", sanMove: "O-O-O" },
        },
        { gameId: 1, ply: 8, from: "e1", to: "c1" },
      );

      expect(draggedCastle.c1).toBeUndefined();
      expect(draggedCastle.d1).toMatchObject({ dxSquares: -3, dySquares: 0 });
    });

    it("skips glide on new game, orientation flip, same ply update, or multi-ply jump", () => {
      const newGame = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 0, uciMove: null, sanMove: null },
        },
        {
          gameId: 2,
          boardOrientation: "White",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
      );
      expect(newGame).toEqual({});

      const flip = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 0, uciMove: null, sanMove: null },
        },
        {
          gameId: 1,
          boardOrientation: "Black",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
      );
      expect(flip).toEqual({});

      const samePly = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 1, uciMove: "e2e4", sanMove: "e4" },
        },
      );
      expect(samePly).toEqual({});

      const multiPlyJump = computePieceGlides(
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 0, uciMove: null, sanMove: null },
        },
        {
          gameId: 1,
          boardOrientation: "White",
          entry: { ply: 4, uciMove: "d7d5", sanMove: "d5" },
        },
      );
      expect(multiPlyJump).toEqual({});
    });
  });

  describe("computePromotionAnchor", () => {
    it("anchors White rank-8 promotion downward on normal board and upward on flipped board", () => {
      const normal = computePromotionAnchor("e7e8q", "White");
      expect(normal).toMatchObject({
        startSquare: "e7",
        targetSquare: "e8",
        colour: "White",
        col: 4,
        row: 0,
        direction: "down",
      });
      expect(normal?.options.map((o) => o.piece)).toEqual(["Q", "R", "B", "N"]);
      expect(normal?.options.map((o) => o.shortcut)).toEqual([
        "Q",
        "R",
        "B",
        "N",
      ]);

      const flipped = computePromotionAnchor("e7e8q", "Black");
      expect(flipped).toMatchObject({
        startSquare: "e7",
        targetSquare: "e8",
        colour: "White",
        col: 3,
        row: 7,
        direction: "up",
      });
      expect(flipped?.options.map((o) => o.piece)).toEqual([
        "Q",
        "R",
        "B",
        "N",
      ]);
    });

    it("anchors Black rank-1 promotion downward on Black board and upward on White board", () => {
      const normalBlack = computePromotionAnchor("b2a1q", "Black");
      expect(normalBlack).toMatchObject({
        startSquare: "b2",
        targetSquare: "a1",
        colour: "Black",
        col: 7,
        row: 0,
        direction: "down",
      });
      expect(normalBlack?.options.map((o) => o.piece)).toEqual([
        "q",
        "r",
        "b",
        "n",
      ]);

      const flippedWhite = computePromotionAnchor("b2a1q", "White");
      expect(flippedWhite).toMatchObject({
        startSquare: "b2",
        targetSquare: "a1",
        colour: "Black",
        col: 0,
        row: 7,
        direction: "up",
      });
      expect(flippedWhite?.options.map((o) => o.piece)).toEqual([
        "q",
        "r",
        "b",
        "n",
      ]);
    });

    it("returns null for empty or malformed promotion moves", () => {
      expect(computePromotionAnchor(null, "White")).toBeNull();
      expect(computePromotionAnchor("", "White")).toBeNull();
      expect(computePromotionAnchor("e7", "White")).toBeNull();
      expect(computePromotionAnchor("z9e8q", "White")).toBeNull();
    });
  });
});

function reverseRookOrUndefined<T>(value: T | undefined): T {
  expect(value).toBeDefined();
  return value as T;
}
