import { describe, expect, it } from "vitest";
import { startingPosition } from "./constants";
import {
  computeMaterialSummary,
  computeMaterialSummaryFromTimeline,
  getSideToMoveFromFen,
  type MaterialTimelineEntry,
} from "./material";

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

  describe("computeMaterialSummaryFromTimeline", () => {
    it("retains White's captured Queen in Black's tray after White promotes a pawn to a replacement Queen", () => {
      // Ply 0: White has Q(d5), R(h1), P(a7) [15]; Black has q(d8), r(h8), p(g7) [15]
      const initialFen = "3qk2r/P5p1/8/3Q4/8/8/8/4K2R b Kk - 0 1";
      const timeline: MaterialTimelineEntry[] = [
        { fen: initialFen, sanMove: null },
        // Ply 1: Black captures White's Queen (Q: 1 -> 0)
        { fen: "4k2r/P5p1/8/3q4/8/8/8/4K2R w Kk - 0 2", sanMove: "Qxd5" },
        // Ply 2: White promotes a7 pawn to a replacement Queen (P: 1 -> 0, Q: 0 -> 1)
        { fen: "Q3k2r/6p1/8/3q4/8/8/8/4K2R b Kk - 0 2", sanMove: "a8=Q+" },
        // Ply 3: Black captures the promoted Queen as well (Q: 1 -> 0 again)
        { fen: "q3k2r/6p1/8/8/8/8/8/4K2R w Kk - 0 3", sanMove: "Qxa8" },
      ];

      // Ply 0: no captures yet, equal material.
      const ply0 = computeMaterialSummaryFromTimeline(timeline, 0, initialFen);
      expect(ply0.White.capturedPieces).toEqual([]);
      expect(ply0.Black.capturedPieces).toEqual([]);
      expect(ply0.balance).toBe(0);

      // Ply 1: Black has captured White's Queen and leads by +9.
      const ply1 = computeMaterialSummaryFromTimeline(timeline, 1, initialFen);
      expect(ply1.White.capturedPieces).toEqual([]);
      expect(ply1.Black.capturedPieces).toEqual([{ piece: "Q", count: 1 }]);
      expect(ply1.White.materialScore).toBe(6);
      expect(ply1.Black.materialScore).toBe(15);
      expect(ply1.Black.materialAdvantage).toBe(9);
      expect(ply1.balance).toBe(-9);

      // Ply 2 (regression case): White now has 1 Queen again (matching baseline),
      // yet Black's captured tray must keep White's Queen rather than replacing it with a Pawn.
      const ply2 = computeMaterialSummaryFromTimeline(timeline, 2, initialFen);
      expect(ply2.White.capturedPieces).toEqual([]);
      expect(ply2.Black.capturedPieces).toEqual([{ piece: "Q", count: 1 }]);
      expect(ply2.White.materialScore).toBe(14);
      expect(ply2.Black.materialScore).toBe(15);
      expect(ply2.White.materialAdvantage).toBe(0);
      expect(ply2.Black.materialAdvantage).toBe(1);
      expect(ply2.balance).toBe(-1);

      // Ply 3: capturing the promoted Queen records two captured White Queens.
      const ply3 = computeMaterialSummaryFromTimeline(timeline, 3, initialFen);
      expect(ply3.White.capturedPieces).toEqual([]);
      expect(ply3.Black.capturedPieces).toEqual([{ piece: "Q", count: 2 }]);
      expect(ply3.White.materialScore).toBe(5);
      expect(ply3.Black.materialScore).toBe(15);
      expect(ply3.Black.materialAdvantage).toBe(10);
      expect(ply3.balance).toBe(-10);
    });

    it("records exact captured pieces on promotion captures and underpromotion captures without phantom pawns", () => {
      const initialFen = "3r2k1/4P3/8/8/8/8/4p3/3R2K1 w - - 0 1";
      const timeline: MaterialTimelineEntry[] = [
        { fen: initialFen, sanMove: null },
        // White captures Black's Rook on d8 and promotes to a Queen.
        { fen: "3Q2k1/8/8/8/8/8/4p3/3R2K1 b - - 0 1", sanMove: "exd8=Q" },
        // Black captures White's Rook on d1 and underpromotes to a Knight.
        { fen: "3Q2k1/8/8/8/8/8/8/3n2K1 w - - 0 2", sanMove: "exd1=N" },
      ];

      const afterWhitePromoCapture = computeMaterialSummaryFromTimeline(
        timeline,
        1,
        initialFen,
      );
      expect(afterWhitePromoCapture.White.capturedPieces).toEqual([
        { piece: "r", count: 1 },
      ]);
      expect(afterWhitePromoCapture.Black.capturedPieces).toEqual([]);
      expect(afterWhitePromoCapture.White.materialScore).toBe(14);
      expect(afterWhitePromoCapture.Black.materialScore).toBe(1);
      expect(afterWhitePromoCapture.White.materialAdvantage).toBe(13);

      const afterBlackUnderpromoCapture = computeMaterialSummaryFromTimeline(
        timeline,
        2,
        initialFen,
      );
      expect(afterBlackUnderpromoCapture.White.capturedPieces).toEqual([
        { piece: "r", count: 1 },
      ]);
      expect(afterBlackUnderpromoCapture.Black.capturedPieces).toEqual([
        { piece: "R", count: 1 },
      ]);
      expect(afterBlackUnderpromoCapture.White.materialScore).toBe(9);
      expect(afterBlackUnderpromoCapture.Black.materialScore).toBe(3);
      expect(afterBlackUnderpromoCapture.White.materialAdvantage).toBe(6);
      expect(afterBlackUnderpromoCapture.Black.materialAdvantage).toBe(0);
    });

    it("records en passant pawn captures for both White and Black", () => {
      const timeline: MaterialTimelineEntry[] = [
        { fen: startingPosition, sanMove: null },
        {
          fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
          sanMove: "e4",
        },
        {
          fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2",
          sanMove: "c5",
        },
        {
          fen: "rnbqkbnr/pp1ppppp/8/2p1P3/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2",
          sanMove: "e5",
        },
        {
          fen: "rnbqkbnr/pp2pppp/8/2ppP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3",
          sanMove: "d5",
        },
        // Ply 5: White captures d5 pawn en passant.
        {
          fen: "rnbqkbnr/pp2pppp/3P4/2p5/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3",
          sanMove: "exd6",
        },
        {
          fen: "rnbqkbnr/pp2pppp/3P4/8/2p5/8/PPPP1PPP/RNBQKBNR w KQkq - 0 4",
          sanMove: "c4",
        },
        {
          fen: "rnbqkbnr/pp2pppp/3P4/8/1Pp5/8/P1PP1PPP/RNBQKBNR b KQkq b3 0 4",
          sanMove: "b4",
        },
        // Ply 8: Black captures b4 pawn en passant.
        {
          fen: "rnbqkbnr/pp2pppp/3P4/8/8/1p6/P1PP1PPP/RNBQKBNR w KQkq - 0 5",
          sanMove: "cxb3",
        },
      ];

      const afterWhiteEp = computeMaterialSummaryFromTimeline(
        timeline,
        5,
        startingPosition,
      );
      expect(afterWhiteEp.White.capturedPieces).toEqual([
        { piece: "p", count: 1 },
      ]);
      expect(afterWhiteEp.Black.capturedPieces).toEqual([]);
      expect(afterWhiteEp.White.materialScore).toBe(39);
      expect(afterWhiteEp.Black.materialScore).toBe(38);
      expect(afterWhiteEp.White.materialAdvantage).toBe(1);

      const afterBlackEp = computeMaterialSummaryFromTimeline(
        timeline,
        8,
        startingPosition,
      );
      expect(afterBlackEp.White.capturedPieces).toEqual([
        { piece: "p", count: 1 },
      ]);
      expect(afterBlackEp.Black.capturedPieces).toEqual([
        { piece: "P", count: 1 },
      ]);
      expect(afterBlackEp.White.materialScore).toBe(38);
      expect(afterBlackEp.Black.materialScore).toBe(38);
      expect(afterBlackEp.balance).toBe(0);
    });

    it("sorts timeline-recorded captures by Q, R, B, N, P regardless of capture order", () => {
      const initialFen = "8/8/k7/8/3qrbnp/8/8/1K5Q w - - 0 1";
      const timeline: MaterialTimelineEntry[] = [
        { fen: initialFen, sanMove: null },
        { fen: "8/8/k7/8/3qrbnQ/8/8/1K6 b - - 0 1", sanMove: "Qxh4" },
        { fen: "8/8/8/k7/3qrbnQ/8/8/1K6 w - - 1 2", sanMove: "Ka5" },
        { fen: "8/8/8/k7/3qrbQ1/8/8/1K6 b - - 0 2", sanMove: "Qxg4" },
        { fen: "8/8/k7/8/3qrbQ1/8/8/1K6 w - - 1 3", sanMove: "Ka6" },
        { fen: "8/8/k7/8/3qrQ2/8/8/1K6 b - - 0 3", sanMove: "Qxf4" },
        { fen: "8/8/8/k7/3qrQ2/8/8/1K6 w - - 1 4", sanMove: "Ka5" },
        { fen: "8/8/8/k7/3qQ3/8/8/1K6 b - - 0 4", sanMove: "Qxe4" },
        { fen: "8/8/k7/8/3qQ3/8/8/1K6 w - - 1 5", sanMove: "Ka6" },
        { fen: "8/8/k7/8/3Q4/8/8/1K6 b - - 0 5", sanMove: "Qxd4" },
      ];

      const summary = computeMaterialSummaryFromTimeline(
        timeline,
        timeline.length - 1,
        initialFen,
      );

      expect(summary.White.capturedPieces).toEqual([
        { piece: "q", count: 1 },
        { piece: "r", count: 1 },
        { piece: "b", count: 1 },
        { piece: "n", count: 1 },
        { piece: "p", count: 1 },
      ]);
      expect(summary.Black.capturedPieces).toEqual([]);
      expect(summary.White.materialScore).toBe(9);
      expect(summary.Black.materialScore).toBe(0);
      expect(summary.White.materialAdvantage).toBe(9);
    });

    it("handles custom imbalanced starting FENs, empty timelines, and clamped ply bounds", () => {
      // White starts with R + P (6) vs Black 2 p (2) -> White +4 with zero captures.
      const customStartFen = "4k3/pp6/8/8/8/8/P7/R3K3 w Q - 0 1";
      const emptySummary = computeMaterialSummaryFromTimeline(
        [],
        0,
        customStartFen,
      );
      expect(emptySummary.White.capturedPieces).toEqual([]);
      expect(emptySummary.Black.capturedPieces).toEqual([]);
      expect(emptySummary.White.materialAdvantage).toBe(4);
      expect(emptySummary.balance).toBe(4);

      const timeline: MaterialTimelineEntry[] = [
        { fen: customStartFen, sanMove: null },
        { fen: "4k3/Rp6/8/8/8/8/P7/4K3 b - - 0 1", sanMove: "Rxa7" },
      ];

      // Out-of-range high ply clamps to the latest entry.
      const clampedHigh = computeMaterialSummaryFromTimeline(
        timeline,
        99,
        customStartFen,
      );
      expect(clampedHigh.White.capturedPieces).toEqual([
        { piece: "p", count: 1 },
      ]);
      expect(clampedHigh.White.materialAdvantage).toBe(5);

      // Negative and NaN plies clamp to ply 0.
      const clampedLow = computeMaterialSummaryFromTimeline(
        timeline,
        -3,
        customStartFen,
      );
      expect(clampedLow.White.capturedPieces).toEqual([]);
      expect(clampedLow.White.materialAdvantage).toBe(4);

      const clampedNaN = computeMaterialSummaryFromTimeline(
        timeline,
        Number.NaN,
        customStartFen,
      );
      expect(clampedNaN.White.capturedPieces).toEqual([]);
      expect(clampedNaN.White.materialAdvantage).toBe(4);
    });
  });
});
