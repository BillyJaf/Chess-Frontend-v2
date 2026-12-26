import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../types/types";
import { startingPosition } from "./constants";
import { formatPgnDate, formatPgnResult, generatePgn } from "./pgn";

function makeTimeline(initialFen: string, sanMoves: string[]): HistoryEntry[] {
  const entries: HistoryEntry[] = [
    {
      ply: 0,
      fen: initialFen,
      uciMove: null,
      sanMove: null,
      gameOver: null,
    },
  ];

  sanMoves.forEach((san, index) => {
    entries.push({
      ply: index + 1,
      fen: initialFen,
      uciMove: "e2e4",
      sanMove: san,
      gameOver: null,
    });
  });

  return entries;
}

describe("pgn", () => {
  describe("formatPgnResult", () => {
    it("maps ongoing, checkmate, draw, and resignation terminations to standard PGN result tags", () => {
      expect(formatPgnResult(null)).toBe("*");
      expect(formatPgnResult({ kind: "backend", result: "White" })).toBe("1-0");
      expect(formatPgnResult({ kind: "backend", result: "Black" })).toBe("0-1");
      expect(formatPgnResult({ kind: "backend", result: "Stalemate" })).toBe(
        "1/2-1/2",
      );
      expect(
        formatPgnResult({ kind: "backend", result: "InsufficientMaterial" }),
      ).toBe("1/2-1/2");
      expect(
        formatPgnResult({ kind: "backend", result: "FiftyMoveRule" }),
      ).toBe("1/2-1/2");
      expect(formatPgnResult({ kind: "resignation", winner: "White" })).toBe(
        "1-0",
      );
      expect(formatPgnResult({ kind: "resignation", winner: "Black" })).toBe(
        "0-1",
      );
    });
  });

  describe("formatPgnDate", () => {
    it("formats Dates as YYYY.MM.DD and handles invalid dates gracefully", () => {
      expect(formatPgnDate(new Date(2026, 0, 5))).toBe("2026.01.05");
      expect(formatPgnDate(new Date(2026, 11, 26))).toBe("2026.12.26");
      expect(formatPgnDate("2026.07.04")).toBe("2026.07.04");
      expect(formatPgnDate(new Date("invalid"))).toBe("????.??.??");
    });
  });

  describe("generatePgn", () => {
    it("generates standard PGN without SetUp/FEN tags for an ongoing standard game", () => {
      const timeline = makeTimeline(startingPosition, [
        "e4",
        "e5",
        "Nf3",
        "Nc6",
        "Bb5",
      ]);

      const pgn = generatePgn({
        timeline,
        initialFen: startingPosition,
        playerColour: "White",
        botModel: "intermediate",
        termination: null,
        date: "2026.12.26",
      });

      expect(pgn).toBe(
        [
          '[Event "Casual Game"]',
          '[Site "Chess"]',
          '[Date "2026.12.26"]',
          '[Round "-"]',
          '[White "Player"]',
          '[Black "Bot (Intermediate)"]',
          '[Result "*"]',
          "",
          "1. e4 e5 2. Nf3 Nc6 3. Bb5 *",
        ].join("\n"),
      );
      expect(pgn).not.toContain("[SetUp");
      expect(pgn).not.toContain("[FEN");
    });

    it("generates valid movetext when no moves have been played yet", () => {
      const timeline = makeTimeline(startingPosition, []);

      const pgn = generatePgn({
        timeline,
        initialFen: startingPosition,
        playerColour: "White",
        botModel: "beginner",
        termination: null,
        date: "2026.12.26",
      });

      expect(pgn).toContain('[Black "Bot (Beginner)"]');
      expect(pgn).toContain('[Result "*"]');
      expect(pgn.endsWith("\n\n*")).toBe(true);
    });

    it("includes SetUp and FEN headers and ellipsis numbering for custom Black-first FEN starts", () => {
      const customBlackFen =
        "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 4 25";
      const timeline = makeTimeline(customBlackFen, ["O-O", "O-O", "d6", "c3"]);

      const pgn = generatePgn({
        timeline,
        initialFen: customBlackFen,
        playerColour: "Black",
        botModel: "advanced",
        termination: null,
        date: "2026.12.26",
      });

      expect(pgn).toBe(
        [
          '[Event "Casual Game"]',
          '[Site "Chess"]',
          '[Date "2026.12.26"]',
          '[Round "-"]',
          '[White "Bot (Advanced)"]',
          '[Black "Player"]',
          '[Result "*"]',
          '[SetUp "1"]',
          `[FEN "${customBlackFen}"]`,
          "",
          "25... O-O 26. O-O d6 27. c3 *",
        ].join("\n"),
      );
    });

    it("formats checkmate results for both White and Black victories", () => {
      const scholarsMate = makeTimeline(startingPosition, [
        "e4",
        "e5",
        "Qh5",
        "Nc6",
        "Bc4",
        "Nf6",
        "Qxf7#",
      ]);

      const whiteWinPgn = generatePgn({
        timeline: scholarsMate,
        initialFen: startingPosition,
        playerColour: "White",
        botModel: "beginner",
        termination: { kind: "backend", result: "White" },
        date: "2026.12.26",
      });

      expect(whiteWinPgn).toContain('[Result "1-0"]');
      expect(
        whiteWinPgn.endsWith("\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0"),
      ).toBe(true);

      const foolsMate = makeTimeline(startingPosition, [
        "f3",
        "e5",
        "g4",
        "Qh4#",
      ]);

      const blackWinPgn = generatePgn({
        timeline: foolsMate,
        initialFen: startingPosition,
        playerColour: "Black",
        botModel: "intermediate",
        termination: { kind: "backend", result: "Black" },
        date: "2026.12.26",
      });

      expect(blackWinPgn).toContain('[White "Bot (Intermediate)"]');
      expect(blackWinPgn).toContain('[Black "Player"]');
      expect(blackWinPgn).toContain('[Result "0-1"]');
      expect(blackWinPgn.endsWith("\n\n1. f3 e5 2. g4 Qh4# 0-1")).toBe(true);
    });

    it("formats all draw outcomes (stalemate, insufficient material, 50-move rule) as 1/2-1/2", () => {
      const customEndgameFen = "7k/5Q2/6K1/8/8/8/8/8 w - - 0 50";
      const timeline = makeTimeline(customEndgameFen, ["Qg7"]);

      for (const result of [
        "Stalemate",
        "InsufficientMaterial",
        "FiftyMoveRule",
      ] as const) {
        const pgn = generatePgn({
          timeline,
          initialFen: customEndgameFen,
          playerColour: "White",
          botModel: "intermediate",
          termination: { kind: "backend", result },
          date: "2026.12.26",
        });

        expect(pgn).toContain('[Result "1/2-1/2"]');
        expect(pgn).toContain('[SetUp "1"]');
        expect(pgn).toContain(`[FEN "${customEndgameFen}"]`);
        expect(pgn.endsWith("\n\n50. Qg7 1/2-1/2")).toBe(true);
      }
    });

    it("formats resignations with the winner's result tag", () => {
      const timeline = makeTimeline(startingPosition, ["e4", "c5", "Nf3"]);

      const whiteResignedPgn = generatePgn({
        timeline,
        initialFen: startingPosition,
        playerColour: "White",
        botModel: "advanced",
        termination: { kind: "resignation", winner: "Black" },
        date: "2026.12.26",
      });

      expect(whiteResignedPgn).toContain('[Result "0-1"]');
      expect(whiteResignedPgn.endsWith("\n\n1. e4 c5 2. Nf3 0-1")).toBe(true);

      const blackResignedPgn = generatePgn({
        timeline,
        initialFen: startingPosition,
        playerColour: "Black",
        botModel: "advanced",
        termination: { kind: "resignation", winner: "White" },
        date: "2026.12.26",
      });

      expect(blackResignedPgn).toContain('[Result "1-0"]');
      expect(blackResignedPgn.endsWith("\n\n1. e4 c5 2. Nf3 1-0")).toBe(true);
    });

    it("wraps long movetext cleanly at 80 characters without splitting tokens", () => {
      const longMoves = [
        "e4",
        "e5",
        "Nf3",
        "Nc6",
        "Bb5",
        "a6",
        "Ba4",
        "Nf6",
        "O-O",
        "Be7",
        "Re1",
        "b5",
        "Bb3",
        "d6",
        "c3",
        "O-O",
        "h3",
        "Nb8",
        "d4",
        "Nbd7",
        "Nbd2",
        "Bb7",
        "Bc2",
        "Re8",
      ];
      const timeline = makeTimeline(startingPosition, longMoves);

      const pgn = generatePgn({
        timeline,
        initialFen: startingPosition,
        playerColour: "White",
        botModel: "intermediate",
        termination: null,
        date: "2026.12.26",
      });

      const [, movetext] = pgn.split("\n\n");
      const lines = movetext.split("\n");
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(80);
      }
      expect(movetext.replace(/\n/g, " ")).toBe(
        "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 Bb7 12. Bc2 Re8 *",
      );
    });
  });
});
