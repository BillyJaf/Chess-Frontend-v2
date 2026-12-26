import { describe, expect, it } from "vitest";
import { startingPosition } from "./constants";
import { computeMaterialSummary, getSideToMoveFromFen } from "./material";

describe("material", () => {
  it("returns zero captures and even material on the standard starting position", () => {
    const summary = computeMaterialSummary(startingPosition, startingPosition);

    expect(summary.White.capturedPieces).toEqual([]);
    expect(summary.White.materialScore).toBe(39);
    expect(summary.White.materialAdvantage).toBe(0);

    expect(summary.Black.capturedPieces).toEqual([]);
    expect(summary.Black.materialScore).toBe(39);
    expect(summary.Black.materialAdvantage).toBe(0);

    expect(summary.balance).toBe(0);
  });

  it("credits Black with a captured White pawn and +1 after 1. e4 Nc6 2. Nf3 Nf6 3. d4 Nxe4", () => {
    const fenAfterNxe4 =
      "r1bqkb1r/pppppppp/2n5/8/3Pn3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4";

    const summary = computeMaterialSummary(fenAfterNxe4, startingPosition);

    expect(summary.White.capturedPieces).toEqual([]);
    expect(summary.White.materialScore).toBe(38);
    expect(summary.White.materialAdvantage).toBe(0);

    expect(summary.Black.capturedPieces).toEqual([{ piece: "P", count: 1 }]);
    expect(summary.Black.materialScore).toBe(39);
    expect(summary.Black.materialAdvantage).toBe(1);

    expect(summary.balance).toBe(-1);
    expect(getSideToMoveFromFen(fenAfterNxe4)).toBe("White");
  });

  it("sorts captured opponent pieces by descending value (Q, R, B, N, P)", () => {
    // White has captured Black's Q, 1 R, 1 B, 2 N, 3 P (1 + 2 + 2 + 2 + 8 -> 0, 1, 1, 0, 5)
    // Black has captured White's 1 R, 2 B, 1 N, 2 P (1 + 2 + 2 + 2 + 8 -> 1, 1, 0, 1, 6)
    const midgameFen = "4k2r/ppppp3/5b2/8/8/5N2/PPPPPP2/R2QK3 w - - 0 20";

    const summary = computeMaterialSummary(midgameFen, startingPosition);

    expect(summary.White.capturedPieces).toEqual([
      { piece: "q", count: 1 },
      { piece: "r", count: 1 },
      { piece: "b", count: 1 },
      { piece: "n", count: 2 },
      { piece: "p", count: 3 },
    ]);
    expect(summary.Black.capturedPieces).toEqual([
      { piece: "R", count: 1 },
      { piece: "B", count: 2 },
      { piece: "N", count: 1 },
      { piece: "P", count: 2 },
    ]);

    // White on board: Q(9) + R(5) + N(3) + 6P(6) = 23
    // Black on board: r(5) + b(3) + 5p(5) = 13
    expect(summary.White.materialScore).toBe(23);
    expect(summary.Black.materialScore).toBe(13);
    expect(summary.White.materialAdvantage).toBe(10);
    expect(summary.Black.materialAdvantage).toBe(0);
    expect(summary.balance).toBe(10);
  });

  it("shows both sides' captured pieces with zero material advantage after equal trades", () => {
    // Both Queens and one pair of Knights have been traded off.
    const tradedFen =
      "r1b1kbnr/pppppppp/8/8/8/8/PPPPPPPP/R1B1KBNR w KQkq - 0 10";

    const summary = computeMaterialSummary(tradedFen, startingPosition);

    expect(summary.White.capturedPieces).toEqual([
      { piece: "q", count: 1 },
      { piece: "n", count: 1 },
    ]);
    expect(summary.Black.capturedPieces).toEqual([
      { piece: "Q", count: 1 },
      { piece: "N", count: 1 },
    ]);
    expect(summary.White.materialScore).toBe(27);
    expect(summary.Black.materialScore).toBe(27);
    expect(summary.White.materialAdvantage).toBe(0);
    expect(summary.Black.materialAdvantage).toBe(0);
    expect(summary.balance).toBe(0);
  });

  it("clamps promoted extras at 0 and computes accurate material advantage after pawn promotion", () => {
    // Standard start where White promotes a pawn to a second Queen (no captures).
    const fenWithSecondWhiteQueen =
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQQBNR b KQkq - 0 12";

    const summary = computeMaterialSummary(
      fenWithSecondWhiteQueen,
      startingPosition,
    );

    expect(summary.White.capturedPieces).toEqual([]);
    // The promoted White pawn became a second Queen rather than being captured by Black.
    expect(summary.Black.capturedPieces).toEqual([]);
    // White: 2Q(18) + 2R(10) + 2B(6) + 2N(6) + 7P(7) = 47 vs Black 39 => +8
    expect(summary.White.materialScore).toBe(47);
    expect(summary.Black.materialScore).toBe(39);
    expect(summary.White.materialAdvantage).toBe(8);
    expect(summary.Black.materialAdvantage).toBe(0);
  });

  it("handles promotion combined with real captures and underpromotions accurately", () => {
    // White lost 2 pawns to capture and promoted 1 pawn to a 2nd Queen (2Q, 5P remaining).
    // Black promoted 1 pawn to a 3rd Knight while capturing a White Rook (3n, 7p remaining).
    const complexPromotionFen =
      "rnbqkbnr/ppppppp1/8/8/8/7n/PPPPP3/RNBQQBN1 w Qkq - 0 30";

    const summary = computeMaterialSummary(
      complexPromotionFen,
      startingPosition,
    );

    expect(summary.White.capturedPieces).toEqual([]);
    expect(summary.Black.capturedPieces).toEqual([
      { piece: "R", count: 1 },
      { piece: "P", count: 2 },
    ]);

    // White: 2Q(18) + 1R(5) + 2B(6) + 2N(6) + 5P(5) = 40
    // Black: 1q(9) + 2r(10) + 2b(6) + 3n(9) + 7p(7) = 41
    expect(summary.White.materialScore).toBe(40);
    expect(summary.Black.materialScore).toBe(41);
    expect(summary.White.materialAdvantage).toBe(0);
    expect(summary.Black.materialAdvantage).toBe(1);
  });

  it("compares against initialFen for custom FEN starts and preserves on-board material advantage", () => {
    // Custom endgame start: White has R + P (6), Black has 2 p (2) -> White +4, 0 captures.
    const customStartFen = "4k3/pp6/8/8/8/8/P7/R3K3 w Q - 0 1";
    const startSummary = computeMaterialSummary(customStartFen, customStartFen);

    expect(startSummary.White.capturedPieces).toEqual([]);
    expect(startSummary.Black.capturedPieces).toEqual([]);
    expect(startSummary.White.materialScore).toBe(6);
    expect(startSummary.Black.materialScore).toBe(2);
    expect(startSummary.White.materialAdvantage).toBe(4);
    expect(startSummary.Black.materialAdvantage).toBe(0);

    // White captures one Black pawn on a7: White now shows 1 captured Black pawn and +5.
    const afterWhiteCaptureFen = "4k3/Rp6/8/8/8/8/P7/4K3 b - - 0 1";
    const afterCaptureSummary = computeMaterialSummary(
      afterWhiteCaptureFen,
      customStartFen,
    );

    expect(afterCaptureSummary.White.capturedPieces).toEqual([
      { piece: "p", count: 1 },
    ]);
    expect(afterCaptureSummary.Black.capturedPieces).toEqual([]);
    expect(afterCaptureSummary.White.materialAdvantage).toBe(5);
    expect(afterCaptureSummary.Black.materialAdvantage).toBe(0);
  });

  it("handles promotions in custom endgame FENs without inventing captured pawns", () => {
    const pawnEndgameStart = "7k/4P3/8/8/8/8/8/4K3 w - - 0 1";
    const afterPromotion = "4Q2k/8/8/8/8/8/8/4K3 b - - 0 1";

    const summary = computeMaterialSummary(afterPromotion, pawnEndgameStart);

    expect(summary.White.capturedPieces).toEqual([]);
    expect(summary.Black.capturedPieces).toEqual([]);
    expect(summary.White.materialScore).toBe(9);
    expect(summary.Black.materialScore).toBe(0);
    expect(summary.White.materialAdvantage).toBe(9);
    expect(summary.Black.materialAdvantage).toBe(0);
  });

  it("handles custom FENs starting with extra queens when one is captured", () => {
    const twoQueenStart = "4k3/8/8/8/8/8/QQ6/4K3 b - - 0 1";
    const oneQueenCaptured = "4k3/8/8/8/8/8/1Q6/4K3 w - - 0 2";

    const summary = computeMaterialSummary(oneQueenCaptured, twoQueenStart);

    expect(summary.White.capturedPieces).toEqual([]);
    expect(summary.Black.capturedPieces).toEqual([{ piece: "Q", count: 1 }]);
    expect(summary.White.materialAdvantage).toBe(9);
    expect(summary.Black.materialAdvantage).toBe(0);
  });

  it("parses active colour and handles malformed FEN strings gracefully", () => {
    expect(getSideToMoveFromFen(startingPosition)).toBe("White");
    expect(
      getSideToMoveFromFen(
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
      ),
    ).toBe("Black");
    expect(getSideToMoveFromFen("invalid")).toBeNull();
    expect(getSideToMoveFromFen("")).toBeNull();

    const emptySummary = computeMaterialSummary("", "");
    expect(emptySummary.White.capturedPieces).toEqual([]);
    expect(emptySummary.Black.capturedPieces).toEqual([]);
    expect(emptySummary.balance).toBe(0);
  });
});
