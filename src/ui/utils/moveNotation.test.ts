import { describe, expect, it } from "vitest";
import {
  createInitialGameState,
  gameStateReducer,
  selectDisplayedEntry,
  selectIsViewingHistory,
} from "../context/gameState";
import type { HistoryEntry } from "../types/types";
import { computeSquareHighlights } from "./boardHighlights";
import { startingPosition } from "./constants";
import { computeMaterialSummaryFromTimeline } from "./material";
import {
  buildMoveRows,
  FIFTY_MOVE_WARNING_HALFMOVES,
  formatHistoryBannerLabel,
  formatHistoryBannerParts,
  formatTerminationSummary,
  getHalfmoveClockFromFen,
  parseFenMoveMetadata,
} from "./moveNotation";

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

describe("moveNotation", () => {
  describe("parseFenMoveMetadata", () => {
    it("parses standard starting position metadata", () => {
      expect(parseFenMoveMetadata(startingPosition)).toEqual({
        activeColor: "White",
        halfmoveClock: 0,
        fullmoveNumber: 1,
      });
    });

    it("parses Black-first custom FENs with high halfmove and fullmove counts", () => {
      const fen =
        "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 b - - 84 25";
      expect(parseFenMoveMetadata(fen)).toEqual({
        activeColor: "Black",
        halfmoveClock: 84,
        fullmoveNumber: 25,
      });
      expect(getHalfmoveClockFromFen(fen)).toBe(84);
    });

    it("falls back safely on partial or malformed FEN strings", () => {
      expect(parseFenMoveMetadata("")).toEqual({
        activeColor: "White",
        halfmoveClock: 0,
        fullmoveNumber: 1,
      });
      expect(parseFenMoveMetadata("8/8/8/8/8/8/8/4K2k b - - -1 0")).toEqual({
        activeColor: "Black",
        halfmoveClock: 0,
        fullmoveNumber: 1,
      });
      expect(parseFenMoveMetadata("8/8/8/8/8/8/8/4K2k w - - abc xyz")).toEqual({
        activeColor: "White",
        halfmoveClock: 0,
        fullmoveNumber: 1,
      });
    });
  });

  describe("buildMoveRows", () => {
    it("returns an empty list when only ply 0 is present", () => {
      const timeline = makeTimeline(startingPosition, []);
      expect(buildMoveRows(timeline, startingPosition)).toEqual([]);
    });

    it("pairs moves sequentially for standard White-first games", () => {
      const timeline = makeTimeline(startingPosition, [
        "e4",
        "Nc6",
        "Nf3",
        "Nf6",
        "d4",
      ]);

      expect(buildMoveRows(timeline, startingPosition)).toEqual([
        {
          moveNumber: 1,
          white: { ply: 1, san: "e4" },
          black: { ply: 2, san: "Nc6" },
        },
        {
          moveNumber: 2,
          white: { ply: 3, san: "Nf3" },
          black: { ply: 4, san: "Nf6" },
        },
        {
          moveNumber: 3,
          white: { ply: 5, san: "d4" },
          black: null,
        },
      ]);
    });

    it("renders Black-first custom FENs with an ellipsis slot on the opening row", () => {
      const blackFirstFen =
        "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 4 25";
      const timeline = makeTimeline(blackFirstFen, ["Nf6", "e4", "e5", "Nf3"]);

      expect(buildMoveRows(timeline, blackFirstFen)).toEqual([
        {
          moveNumber: 25,
          white: null,
          black: { ply: 1, san: "Nf6" },
        },
        {
          moveNumber: 26,
          white: { ply: 2, san: "e4" },
          black: { ply: 3, san: "e5" },
        },
        {
          moveNumber: 27,
          white: { ply: 4, san: "Nf3" },
          black: null,
        },
      ]);
    });

    it("handles a single Black move from a Black-first custom FEN", () => {
      const blackFirstFen = "4k3/8/8/8/8/8/8/4K2R b K - 0 1";
      const timeline = makeTimeline(blackFirstFen, ["Kd7"]);

      expect(buildMoveRows(timeline)).toEqual([
        {
          moveNumber: 1,
          white: null,
          black: { ply: 1, san: "Kd7" },
        },
      ]);
    });

    it("starts numbering from custom fullmove numbers on White-first custom FENs", () => {
      const whiteCustomFen = "4k3/4P3/4K3/8/8/8/8/8 w - - 0 42";
      const timeline = makeTimeline(whiteCustomFen, [
        "Kd6",
        "Kf7",
        "Kd7",
        "Kf6",
        "e8=Q",
      ]);

      expect(buildMoveRows(timeline, whiteCustomFen)).toEqual([
        {
          moveNumber: 42,
          white: { ply: 1, san: "Kd6" },
          black: { ply: 2, san: "Kf7" },
        },
        {
          moveNumber: 43,
          white: { ply: 3, san: "Kd7" },
          black: { ply: 4, san: "Kf6" },
        },
        {
          moveNumber: 44,
          white: { ply: 5, san: "e8=Q" },
          black: null,
        },
      ]);
    });
  });

  describe("formatHistoryBannerLabel", () => {
    it("formats starting position and White/Black SAN moves with accurate ply counts", () => {
      const timeline = makeTimeline(startingPosition, [
        "e4",
        "e5",
        "Nf3",
        "Nc6",
        "Bb5",
        "a6",
      ]);
      const rows = buildMoveRows(timeline, startingPosition);

      expect(formatHistoryBannerLabel(rows, 0, 6)).toBe(
        "Starting position (Ply 0 of 6)",
      );
      expect(formatHistoryBannerLabel(rows, 1, 6)).toBe(
        "Viewing 1. e4 (Ply 1 of 6)",
      );
      expect(formatHistoryBannerLabel(rows, 2, 6)).toBe(
        "Viewing 1... e5 (Ply 2 of 6)",
      );
      expect(formatHistoryBannerLabel(rows, 3, 6)).toBe(
        "Viewing 2. Nf3 (Ply 3 of 6)",
      );
      expect(formatHistoryBannerLabel(rows, 4, 6)).toBe(
        "Viewing 2... Nc6 (Ply 4 of 6)",
      );

      expect(formatHistoryBannerParts(rows, 0, 6)).toEqual({
        moveLabel: "Starting position",
        plyLabel: "Ply 0 of 6",
      });
      expect(formatHistoryBannerParts(rows, 3, 6)).toEqual({
        moveLabel: "Viewing 2. Nf3",
        plyLabel: "Ply 3 of 6",
      });
      expect(formatHistoryBannerParts(rows, 2, 6)).toEqual({
        moveLabel: "Viewing 1... e5",
        plyLabel: "Ply 2 of 6",
      });
    });

    it("honours custom Black-first FEN move numbers and falls back safely for unknown plies", () => {
      const blackFirstFen =
        "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 4 25";
      const timeline = makeTimeline(blackFirstFen, ["Nf6", "e4", "e5", "Nf3"]);
      const rows = buildMoveRows(timeline, blackFirstFen);

      expect(formatHistoryBannerLabel(rows, 0, 4)).toBe(
        "Starting position (Ply 0 of 4)",
      );
      expect(formatHistoryBannerLabel(rows, 1, 4)).toBe(
        "Viewing 25... Nf6 (Ply 1 of 4)",
      );
      expect(formatHistoryBannerLabel(rows, 2, 4)).toBe(
        "Viewing 26. e4 (Ply 2 of 4)",
      );
      expect(formatHistoryBannerLabel(rows, 3, 4)).toBe(
        "Viewing 26... e5 (Ply 3 of 4)",
      );
      expect(formatHistoryBannerLabel([], 2, 4)).toBe("Viewing Ply 2 of 4");
    });
  });

  describe("formatTerminationSummary", () => {
    it("formats player-centric checkmate wins and losses", () => {
      expect(
        formatTerminationSummary({ kind: "backend", result: "White" }, "White"),
      ).toEqual({
        headline: "You Won",
        reason: "Checkmate",
        summary: "You Won · Checkmate",
        outcome: "win",
      });

      expect(
        formatTerminationSummary({ kind: "backend", result: "White" }, "Black"),
      ).toEqual({
        headline: "Bot Won",
        reason: "Checkmate",
        summary: "Bot Won · Checkmate",
        outcome: "loss",
      });
    });

    it("formats all backend draw reasons", () => {
      expect(
        formatTerminationSummary(
          { kind: "backend", result: "Stalemate" },
          "White",
        ),
      ).toEqual({
        headline: "Draw",
        reason: "Stalemate",
        summary: "Draw · Stalemate",
        outcome: "draw",
      });

      expect(
        formatTerminationSummary(
          { kind: "backend", result: "InsufficientMaterial" },
          "Black",
        ),
      ).toEqual({
        headline: "Draw",
        reason: "Insufficient Material",
        summary: "Draw · Insufficient Material",
        outcome: "draw",
      });

      expect(
        formatTerminationSummary(
          { kind: "backend", result: "FiftyMoveRule" },
          "White",
        ),
      ).toEqual({
        headline: "Draw",
        reason: "50-Move Rule",
        summary: "Draw · 50-Move Rule",
        outcome: "draw",
      });
    });

    it("formats resignation outcomes", () => {
      expect(
        formatTerminationSummary(
          { kind: "resignation", winner: "Black" },
          "White",
        ),
      ).toEqual({
        headline: "Bot Won",
        reason: "Resignation",
        summary: "Bot Won · Resignation",
        outcome: "loss",
      });

      expect(
        formatTerminationSummary(
          { kind: "resignation", winner: "Black" },
          "Black",
        ),
      ).toEqual({
        headline: "You Won",
        reason: "Resignation",
        summary: "You Won · Resignation",
        outcome: "win",
      });
    });
  });

  describe("50-move threshold & synchronised replay scrubbing", () => {
    it("identifies halfmove clocks around the 80-ply 50-move warning threshold", () => {
      const fen79 = "4k3/8/8/8/8/8/4R3/4K3 w - - 79 60";
      const fen80 = "4k3/8/8/8/8/8/4R3/4K3 b - - 80 60";
      const fen99 = "4k3/8/8/8/8/8/4R3/4K3 w - - 99 70";

      expect(getHalfmoveClockFromFen(fen79)).toBeLessThan(
        FIFTY_MOVE_WARNING_HALFMOVES,
      );
      expect(getHalfmoveClockFromFen(fen80)).toBeGreaterThanOrEqual(
        FIFTY_MOVE_WARNING_HALFMOVES,
      );
      expect(getHalfmoveClockFromFen(fen99)).toBe(99);
    });

    it("keeps move rows, board highlights, and captured material in sync while scrubbing plies", () => {
      const fenAfterE4 =
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
      const fenAfterNc6 =
        "r1bqkbnr/pppppppp/2n5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2";
      const fenAfterNf3 =
        "r1bqkbnr/pppppppp/2n5/8/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 2";
      const fenAfterNf6 =
        "r1bqkb1r/pppppppp/2n2n2/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 3 3";
      const fenAfterD4 =
        "r1bqkb1r/pppppppp/2n2n2/8/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq d3 0 3";
      const fenAfterNxe4 =
        "r1bqkb1r/pppppppp/2n5/8/3Pn3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4";

      let state = createInitialGameState();
      state = gameStateReducer(state, {
        type: "COMMIT_PLAYER_MOVE",
        move: {
          fen: fenAfterE4,
          uciMove: "e2e4",
          sanMove: "e4",
          gameOver: null,
        },
      });
      state = gameStateReducer(state, {
        type: "COMMIT_BOT_MOVE",
        move: {
          fen: fenAfterNc6,
          uciMove: "b8c6",
          sanMove: "Nc6",
          gameOver: null,
          legalMoves: {},
        },
      });
      state = gameStateReducer(state, {
        type: "COMMIT_PLAYER_MOVE",
        move: {
          fen: fenAfterNf3,
          uciMove: "g1f3",
          sanMove: "Nf3",
          gameOver: null,
        },
      });
      state = gameStateReducer(state, {
        type: "COMMIT_BOT_MOVE",
        move: {
          fen: fenAfterNf6,
          uciMove: "g8f6",
          sanMove: "Nf6",
          gameOver: null,
          legalMoves: {},
        },
      });
      state = gameStateReducer(state, {
        type: "COMMIT_PLAYER_MOVE",
        move: {
          fen: fenAfterD4,
          uciMove: "d2d4",
          sanMove: "d4",
          gameOver: null,
        },
      });
      state = gameStateReducer(state, {
        type: "COMMIT_BOT_MOVE",
        move: {
          fen: fenAfterNxe4,
          uciMove: "f6e4",
          sanMove: "Nxe4",
          gameOver: null,
          legalMoves: {},
        },
      });

      const rows = buildMoveRows(state.timeline, state.initialFen);
      expect(rows).toHaveLength(3);
      expect(rows[2]).toEqual({
        moveNumber: 3,
        white: { ply: 5, san: "d4" },
        black: { ply: 6, san: "Nxe4" },
      });

      // Live (ply 6): Black captured White's e4 pawn (+1), last move f6 -> e4.
      expect(selectIsViewingHistory(state)).toBe(false);
      let displayed = selectDisplayedEntry(state);
      expect(displayed.ply).toBe(6);
      expect(
        computeMaterialSummaryFromTimeline(
          state.timeline,
          displayed.ply,
          state.initialFen,
        ).Black.materialAdvantage,
      ).toBe(1);
      expect(
        computeSquareHighlights({
          fen: displayed.fen,
          uciMove: displayed.uciMove,
          sanMove: displayed.sanMove,
          selectedOrigin: null,
          legalMoves: {},
        }),
      ).toMatchObject({ lastMoveFrom: "f6", lastMoveTo: "e4" });

      // Step back to ply 5 (before Nxe4): material is even again, last move d2 -> d4.
      state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: 5 });
      expect(selectIsViewingHistory(state)).toBe(true);
      displayed = selectDisplayedEntry(state);
      expect(displayed.ply).toBe(5);
      expect(
        computeMaterialSummaryFromTimeline(
          state.timeline,
          displayed.ply,
          state.initialFen,
        ).Black.capturedPieces,
      ).toEqual([]);
      expect(
        computeSquareHighlights({
          fen: displayed.fen,
          uciMove: displayed.uciMove,
          sanMove: displayed.sanMove,
          selectedOrigin: null,
          legalMoves: {},
        }),
      ).toMatchObject({ lastMoveFrom: "d2", lastMoveTo: "d4" });

      // Jump to start (ply 0): no last move highlight, even material.
      state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: 0 });
      displayed = selectDisplayedEntry(state);
      expect(displayed.ply).toBe(0);
      expect(displayed.fen).toBe(startingPosition);
      expect(
        computeSquareHighlights({
          fen: displayed.fen,
          uciMove: displayed.uciMove,
          sanMove: displayed.sanMove,
          selectedOrigin: null,
          legalMoves: {},
        }),
      ).toMatchObject({ lastMoveFrom: null, lastMoveTo: null });

      // Jump back to live (null): returns cleanly to ply 6.
      state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: null });
      expect(selectIsViewingHistory(state)).toBe(false);
      expect(selectDisplayedEntry(state).ply).toBe(6);
    });
  });
});
