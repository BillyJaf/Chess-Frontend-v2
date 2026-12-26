import { describe, expect, it } from "vitest";
import type { LegalMoves } from "../types/types";
import { startingPosition } from "./constants";
import {
  computeSquareHighlights,
  findSideToMoveKingSquare,
  isCheckSan,
  parseUciMoveSquares,
} from "./boardHighlights";

describe("boardHighlights", () => {
  it("returns empty highlights for the initial position at ply 0", () => {
    const result = computeSquareHighlights({
      fen: startingPosition,
      uciMove: null,
      sanMove: null,
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(result.lastMoveFrom).toBeNull();
    expect(result.lastMoveTo).toBeNull();
    expect(result.checkKingSquare).toBeNull();
    expect(result.selectedOrigin).toBeNull();
    expect(result.legalTargets.size).toBe(0);
    expect(result.hintFrom).toBeNull();
    expect(result.hintTo).toBeNull();
  });

  it("highlights origin and destination squares for a standard last move", () => {
    const fenAfterE4 =
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
    const result = computeSquareHighlights({
      fen: fenAfterE4,
      uciMove: "e2e4",
      sanMove: "e4",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(result.lastMoveFrom).toBe("e2");
    expect(result.lastMoveTo).toBe("e4");
    expect(result.checkKingSquare).toBeNull();
  });

  it("highlights en passant captures as capture legal targets and last-move squares", () => {
    // Position after 1. e4 c5 2. e5 d5 (White pawn on e5 can capture en passant on d6)
    const fenBeforeEnPassant =
      "rnbqkbnr/pp2pppp/8/2ppP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3";
    const fenAfterEnPassant =
      "rnbqkbnr/pp2pppp/3P4/2p5/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3";

    const legalMoves: LegalMoves = {
      e5: [
        {
          endSquare: "e6",
          resultingFEN:
            "rnbqkbnr/pp2pppp/4P3/2pp4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3",
          sanMove: "e6",
          gameOver: null,
        },
        {
          endSquare: "d6",
          resultingFEN: fenAfterEnPassant,
          sanMove: "exd6",
          gameOver: null,
        },
      ],
    };

    const beforeResult = computeSquareHighlights({
      fen: fenBeforeEnPassant,
      uciMove: "d7d5",
      sanMove: "d5",
      selectedOrigin: "e5",
      legalMoves,
    });

    expect(beforeResult.lastMoveFrom).toBe("d7");
    expect(beforeResult.lastMoveTo).toBe("d5");
    expect(beforeResult.legalTargets.get("e6")).toBe("move");
    expect(beforeResult.legalTargets.get("d6")).toBe("capture");

    const afterResult = computeSquareHighlights({
      fen: fenAfterEnPassant,
      uciMove: "e5d6",
      sanMove: "exd6",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(afterResult.lastMoveFrom).toBe("e5");
    expect(afterResult.lastMoveTo).toBe("d6");
    expect(afterResult.checkKingSquare).toBeNull();
  });

  it("deduplicates promotion legal targets and strips promotion suffix from last-move UCI", () => {
    const fenBeforePromotion = "3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1";
    const fenAfterPromotion = "3rQ2k/8/8/8/8/8/8/4K3 b - - 0 1";

    const legalMoves: LegalMoves = {
      e7: [
        {
          endSquare: "e8q",
          resultingFEN: fenAfterPromotion,
          sanMove: "e8=Q",
          gameOver: null,
        },
        {
          endSquare: "e8r",
          resultingFEN: "3rR2k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "e8=R",
          gameOver: null,
        },
        {
          endSquare: "e8b",
          resultingFEN: "3rB2k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "e8=B",
          gameOver: null,
        },
        {
          endSquare: "e8n",
          resultingFEN: "3rN2k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "e8=N",
          gameOver: null,
        },
        {
          endSquare: "d8q",
          resultingFEN: "3Q3k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "exd8=Q+",
          gameOver: null,
        },
        {
          endSquare: "d8r",
          resultingFEN: "3R3k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "exd8=R+",
          gameOver: null,
        },
        {
          endSquare: "d8b",
          resultingFEN: "3B3k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "exd8=B",
          gameOver: null,
        },
        {
          endSquare: "d8n",
          resultingFEN: "3N3k/8/8/8/8/8/8/4K3 b - - 0 1",
          sanMove: "exd8=N",
          gameOver: null,
        },
      ],
    };

    const beforeResult = computeSquareHighlights({
      fen: fenBeforePromotion,
      uciMove: null,
      sanMove: null,
      selectedOrigin: "e7",
      legalMoves,
    });

    expect(beforeResult.legalTargets.size).toBe(2);
    expect(beforeResult.legalTargets.get("e8")).toBe("move");
    expect(beforeResult.legalTargets.get("d8")).toBe("capture");

    const afterPromoCheck = computeSquareHighlights({
      fen: "3Q3k/8/8/8/8/8/8/4K3 b - - 0 1",
      uciMove: "e7d8q",
      sanMove: "exd8=Q+",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(afterPromoCheck.lastMoveFrom).toBe("e7");
    expect(afterPromoCheck.lastMoveTo).toBe("d8");
    expect(afterPromoCheck.checkKingSquare).toBe("h8");
  });

  it("illuminates the side-to-move king on check (+)", () => {
    // White delivers check to Black king on e8 (1. e4 e5 2. Qh5 g6 3. Qxe5+)
    const blackInCheckFen =
      "rnbqkbnr/pppp1p1p/6p1/4Q3/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 0 3";
    const blackInCheck = computeSquareHighlights({
      fen: blackInCheckFen,
      uciMove: "h5e5",
      sanMove: "Qxe5+",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(blackInCheck.lastMoveFrom).toBe("h5");
    expect(blackInCheck.lastMoveTo).toBe("e5");
    expect(blackInCheck.checkKingSquare).toBe("e8");

    // Black delivers check to a castled White king on g1
    const whiteInCheckFen =
      "rnb1k1nr/pppp1ppp/8/2b1p3/4P3/5N2/PPPP1qPP/RNBQ1RK1 w kq - 0 5";
    const whiteInCheck = computeSquareHighlights({
      fen: whiteInCheckFen,
      uciMove: "f6f2",
      sanMove: "Qxf2+",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(whiteInCheck.lastMoveFrom).toBe("f6");
    expect(whiteInCheck.lastMoveTo).toBe("f2");
    expect(whiteInCheck.checkKingSquare).toBe("g1");
  });

  it("illuminates the mated king on checkmate (#)", () => {
    // Fool's mate: 1. f3 e5 2. g4 Qh4# -> White king on e1 is checkmated
    const foolsMateFen =
      "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
    const whiteMated = computeSquareHighlights({
      fen: foolsMateFen,
      uciMove: "d8h4",
      sanMove: "Qh4#",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(whiteMated.lastMoveFrom).toBe("d8");
    expect(whiteMated.lastMoveTo).toBe("h4");
    expect(whiteMated.checkKingSquare).toBe("e1");

    // Scholar's mate: 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# -> Black king on e8 is checkmated
    const scholarsMateFen =
      "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4";
    const blackMated = computeSquareHighlights({
      fen: scholarsMateFen,
      uciMove: "h5f7",
      sanMove: "Qxf7#",
      selectedOrigin: null,
      legalMoves: {},
    });

    expect(blackMated.lastMoveFrom).toBe("h5");
    expect(blackMated.lastMoveTo).toBe("f7");
    expect(blackMated.checkKingSquare).toBe("e8");
  });

  it("supports the reserved hintMove slot including promotion UCI moves", () => {
    const standardHint = computeSquareHighlights({
      fen: startingPosition,
      uciMove: null,
      sanMove: null,
      selectedOrigin: null,
      legalMoves: {},
      hintMove: "g1f3",
    });

    expect(standardHint.hintFrom).toBe("g1");
    expect(standardHint.hintTo).toBe("f3");

    const promoHint = computeSquareHighlights({
      fen: "7k/4P3/8/8/8/8/8/4K3 w - - 0 1",
      uciMove: null,
      sanMove: null,
      selectedOrigin: null,
      legalMoves: {},
      hintMove: "e7e8q",
    });

    expect(promoHint.hintFrom).toBe("e7");
    expect(promoHint.hintTo).toBe("e8");
  });

  it("handles malformed UCI, SAN, and FEN values gracefully", () => {
    expect(parseUciMoveSquares(null)).toBeNull();
    expect(parseUciMoveSquares("e2")).toBeNull();
    expect(parseUciMoveSquares("z9a0")).toBeNull();
    expect(isCheckSan(null)).toBe(false);
    expect(isCheckSan("e4")).toBe(false);
    expect(isCheckSan("O-O+")).toBe(true);
    expect(isCheckSan("O-O-O#")).toBe(true);
    expect(findSideToMoveKingSquare("invalid-fen")).toBeNull();
    expect(findSideToMoveKingSquare("8/8/8/8/8/8/8/8 w - - 0 1")).toBeNull();
  });
});
