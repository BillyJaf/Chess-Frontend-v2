import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import type { HintSuggestion, LegalMoves } from "../types/types";
import { startingPosition } from "../utils/constants";
import {
  fetchHintMove,
  isBackendConnectivityError,
  loadInitialPosition,
  loadLegalMovesForPosition,
  makeBotMove,
} from "../utils/makeBotMove";
import {
  INITIAL_BACKEND_HEALTH,
  reduceBackendHealthChecking,
  reduceBackendHealthError,
  reduceBackendHealthHealthy,
  reduceBackendHealthOffline,
  type BackendHealthState,
} from "./GameSettingsContext";
import {
  createHintCacheKey,
  resolveHintToggle,
  type ActiveHintState,
  type HintCacheKey,
} from "./GameVisualsContext";
import {
  createInitialGameState,
  findUndoTargetPly,
  gameStateReducer,
  selectCanUndo,
  selectCurrentGameState,
  selectDisplayedEntry,
  selectGameHistory,
  selectIsViewingHistory,
  selectUndoTargetPly,
} from "./gameState";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_AFTER_E4_E5 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";
const FEN_AFTER_NF3 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
const FEN_FOOLS_MATE =
  "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";

const SAMPLE_WHITE_OPENING_MOVES: LegalMoves = {
  e2: [
    {
      endSquare: "e4",
      resultingFEN: FEN_AFTER_E4,
      sanMove: "e4",
      gameOver: null,
    },
  ],
};

const SAMPLE_WHITE_SECOND_MOVES: LegalMoves = {
  g1: [
    {
      endSquare: "f3",
      resultingFEN: FEN_AFTER_NF3,
      sanMove: "Nf3",
      gameOver: null,
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("gameState reducer and selectors", () => {
  it("initialises ply 0 timeline, default orientation, and derived selectors", () => {
    const state = createInitialGameState();

    expect(state.gameId).toBe(1);
    expect(state.initialFen).toBe(startingPosition);
    expect(state.playerColour).toBe("White");
    expect(state.boardOrientation).toBe("White");
    expect(state.botModel).toBe("intermediate");
    expect(state.timeline).toEqual([
      {
        ply: 0,
        fen: startingPosition,
        uciMove: null,
        sanMove: null,
        gameOver: null,
      },
    ]);
    expect(state.viewPly).toBeNull();
    expect(state.termination).toBeNull();
    expect(state.failedRequest).toBeNull();

    expect(selectCurrentGameState(state)).toEqual({
      gameOver: null,
      uciMove: null,
      sanMove: null,
      fen: startingPosition,
      legalMoves: {},
    });
    expect(selectDisplayedEntry(state)).toBe(state.timeline[0]);
    expect(selectIsViewingHistory(state)).toBe(false);
    expect(selectGameHistory(state)).toEqual([]);
  });

  it("updates timeline atomically across legal moves, player moves, and bot moves", () => {
    let state = createInitialGameState();

    state = gameStateReducer(state, {
      type: "ATTACH_LEGAL_MOVES",
      input: {
        ply: 0,
        legalMoves: SAMPLE_WHITE_OPENING_MOVES,
        gameOver: null,
        gameId: state.gameId,
        expectedFen: startingPosition,
      },
    });
    expect(selectCurrentGameState(state).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );

    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });

    expect(state.timeline).toHaveLength(2);
    expect(state.timeline[1]).toEqual({
      ply: 1,
      fen: FEN_AFTER_E4,
      uciMove: "e2e4",
      sanMove: "e4",
      gameOver: null,
    });
    expect(selectCurrentGameState(state).legalMoves).toEqual({});
    expect(selectGameHistory(state)).toEqual(["e4"]);

    state = gameStateReducer(state, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_E4_E5,
        uciMove: "e7e5",
        sanMove: "e5",
        gameOver: null,
        legalMoves: SAMPLE_WHITE_SECOND_MOVES,
        gameId: state.gameId,
        expectedFen: FEN_AFTER_E4,
      },
    });

    expect(state.timeline).toHaveLength(3);
    expect(state.timeline[2]).toEqual({
      ply: 2,
      fen: FEN_AFTER_E4_E5,
      uciMove: "e7e5",
      sanMove: "e5",
      gameOver: null,
      legalMoves: SAMPLE_WHITE_SECOND_MOVES,
    });
    expect(selectCurrentGameState(state)).toEqual({
      gameOver: null,
      uciMove: "e7e5",
      sanMove: "e5",
      fen: FEN_AFTER_E4_E5,
      legalMoves: SAMPLE_WHITE_SECOND_MOVES,
    });
    expect(selectGameHistory(state)).toEqual(["e4", "e5"]);
  });

  it("prevents duplicate or stale bot commits and legal move attachments", () => {
    let state = createInitialGameState();
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });

    const botAction = {
      type: "COMMIT_BOT_MOVE" as const,
      move: {
        fen: FEN_AFTER_E4_E5,
        uciMove: "e7e5",
        sanMove: "e5",
        gameOver: null,
        legalMoves: SAMPLE_WHITE_SECOND_MOVES,
        gameId: state.gameId,
        expectedFen: FEN_AFTER_E4,
      },
    };

    const afterFirstBotCommit = gameStateReducer(state, botAction);
    // Re-applying the same async bot response must be ignored (no duplicate move).
    const afterDuplicateBotCommit = gameStateReducer(
      afterFirstBotCommit,
      botAction,
    );
    expect(afterDuplicateBotCommit).toBe(afterFirstBotCommit);
    expect(selectGameHistory(afterDuplicateBotCommit)).toEqual(["e4", "e5"]);

    // Stale gameId commits and attachments are ignored.
    const staleGameCommit = gameStateReducer(afterFirstBotCommit, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_NF3,
        uciMove: "g1f3",
        sanMove: "Nf3",
        gameOver: null,
        legalMoves: {},
        gameId: state.gameId - 1,
      },
    });
    expect(staleGameCommit).toBe(afterFirstBotCommit);

    const staleAttach = gameStateReducer(afterFirstBotCommit, {
      type: "ATTACH_LEGAL_MOVES",
      input: {
        ply: 0,
        legalMoves: {},
        gameId: state.gameId + 99,
      },
    });
    expect(staleAttach).toBe(afterFirstBotCommit);
  });

  it("supports history viewing with viewPly clamping and live-ply normalisation", () => {
    let state = createInitialGameState();
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });
    state = gameStateReducer(state, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_E4_E5,
        uciMove: "e7e5",
        sanMove: "e5",
        gameOver: null,
        legalMoves: SAMPLE_WHITE_SECOND_MOVES,
      },
    });

    // Step back to ply 1.
    state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: 1 });
    expect(state.viewPly).toBe(1);
    expect(selectIsViewingHistory(state)).toBe(true);
    expect(selectDisplayedEntry(state).fen).toBe(FEN_AFTER_E4);
    expect(selectCurrentGameState(state).fen).toBe(FEN_AFTER_E4_E5);

    // Negative ply clamps to 0.
    state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: -3 });
    expect(state.viewPly).toBe(0);
    expect(selectDisplayedEntry(state).fen).toBe(startingPosition);

    // Selecting the latest ply normalises to live view (null).
    state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: 2 });
    expect(state.viewPly).toBeNull();
    expect(selectIsViewingHistory(state)).toBe(false);
    expect(selectDisplayedEntry(state).fen).toBe(FEN_AFTER_E4_E5);

    // Preserves historical viewPly when bot move arrives while inspecting earlier ply.
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_NF3,
        uciMove: "g1f3",
        sanMove: "Nf3",
        gameOver: null,
      },
    });
    state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: 1 });
    state = gameStateReducer(state, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_FOOLS_MATE,
        uciMove: "b8c6",
        sanMove: "Nc6",
        gameOver: null,
        legalMoves: {},
      },
    });
    expect(state.viewPly).toBe(1);
    expect(selectIsViewingHistory(state)).toBe(true);
    expect(selectDisplayedEntry(state).fen).toBe(FEN_AFTER_E4);
  });

  it("restarts monotonically via gameId even on repeated restarts with identical settings", () => {
    let state = createInitialGameState();
    expect(state.gameId).toBe(1);

    // Back-to-back restarts while still at ply 0 always increment gameId.
    state = gameStateReducer(state, { type: "START_NEW_GAME" });
    expect(state.gameId).toBe(2);
    state = gameStateReducer(state, { type: "START_NEW_GAME" });
    expect(state.gameId).toBe(3);

    // Play a move, view history, record an error, then start a custom game.
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });
    state = gameStateReducer(state, { type: "SET_VIEW_PLY", ply: 0 });
    state = gameStateReducer(state, {
      type: "RECORD_FAILED_REQUEST",
      failedRequest: {
        kind: "bot_move",
        fen: FEN_AFTER_E4,
        message: "Backend timeout",
      },
    });

    state = gameStateReducer(state, {
      type: "START_NEW_GAME",
      options: {
        playerColour: "Black",
        botModel: "advanced",
        initialFen: FEN_AFTER_E4,
      },
    });

    expect(state.gameId).toBe(4);
    expect(state.playerColour).toBe("Black");
    expect(state.boardOrientation).toBe("Black");
    expect(state.botModel).toBe("advanced");
    expect(state.initialFen).toBe(FEN_AFTER_E4);
    expect(state.timeline).toHaveLength(1);
    expect(state.timeline[0].fen).toBe(FEN_AFTER_E4);
    expect(state.viewPly).toBeNull();
    expect(state.termination).toBeNull();
    expect(state.failedRequest).toBeNull();
    expect(state.apiError).toBeNull();

    // Starting another game without options preserves colour and model, resets to standard FEN.
    state = gameStateReducer(state, { type: "START_NEW_GAME" });
    expect(state.gameId).toBe(5);
    expect(state.playerColour).toBe("Black");
    expect(state.boardOrientation).toBe("Black");
    expect(state.botModel).toBe("advanced");
    expect(state.initialFen).toBe(startingPosition);
  });

  it("keeps boardOrientation independent of playerColour, gameId, and timeline", () => {
    let state = createInitialGameState();
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });

    const flipped = gameStateReducer(state, { type: "FLIP_BOARD" });
    expect(flipped.boardOrientation).toBe("Black");
    expect(flipped.playerColour).toBe("White");
    expect(flipped.gameId).toBe(state.gameId);
    expect(flipped.timeline).toBe(state.timeline);
    expect(selectGameHistory(flipped)).toEqual(["e4"]);

    const flippedBack = gameStateReducer(flipped, { type: "FLIP_BOARD" });
    expect(flippedBack.boardOrientation).toBe("White");
    expect(flippedBack.playerColour).toBe("White");
    expect(flippedBack.timeline).toBe(state.timeline);

    // Changing botModel mid-game also preserves gameId and timeline.
    const upgradedBot = gameStateReducer(flippedBack, {
      type: "SET_BOT_MODEL",
      botModel: "advanced",
    });
    expect(upgradedBot.botModel).toBe("advanced");
    expect(upgradedBot.gameId).toBe(state.gameId);
    expect(upgradedBot.timeline).toBe(state.timeline);

    // Explicit boardOrientation override is respected on START_NEW_GAME.
    const customOrientation = gameStateReducer(upgradedBot, {
      type: "START_NEW_GAME",
      options: {
        playerColour: "White",
        boardOrientation: "Black",
      },
    });
    expect(customOrientation.playerColour).toBe("White");
    expect(customOrientation.boardOrientation).toBe("Black");
  });

  it("tracks backend and resignation terminations and blocks subsequent moves", () => {
    let state = createInitialGameState({ playerColour: "White" });

    state = gameStateReducer(state, { type: "RESIGN" });
    expect(state.termination).toEqual({
      kind: "resignation",
      winner: "Black",
    });

    const afterAttemptedMove = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });
    expect(afterAttemptedMove).toBe(state);

    // Backend termination via already-game-over custom FEN at ply 0.
    let customEnded = createInitialGameState({ initialFen: FEN_FOOLS_MATE });
    customEnded = gameStateReducer(customEnded, {
      type: "ATTACH_LEGAL_MOVES",
      input: {
        ply: 0,
        legalMoves: {},
        gameOver: "Black",
      },
    });
    expect(customEnded.termination).toEqual({
      kind: "backend",
      result: "Black",
    });
    expect(selectCurrentGameState(customEnded).gameOver).toBe("Black");
  });

  it("handles retry state transitions for initial and bot_move failures", () => {
    let state = createInitialGameState();

    // Retry is a no-op when there is no failed request.
    expect(gameStateReducer(state, { type: "RETRY_LAST_REQUEST" })).toBe(state);

    // Initial request fails.
    state = gameStateReducer(state, {
      type: "RECORD_FAILED_REQUEST",
      failedRequest: {
        kind: "initial",
        fen: startingPosition,
        message: "Could not reach the chess backend.",
      },
      gameId: state.gameId,
    });
    expect(state.failedRequest).toEqual({
      kind: "initial",
      fen: startingPosition,
      message: "Could not reach the chess backend.",
    });
    expect(state.apiError).toBe("Could not reach the chess backend.");

    // Dismissing transient toast keeps failedRequest available for retry.
    state = gameStateReducer(state, { type: "SET_API_ERROR", error: null });
    expect(state.apiError).toBeNull();
    expect(state.failedRequest?.kind).toBe("initial");

    // Retrying an initial failure clears failedRequest and increments retryNonce.
    const previousRetryNonce = state.retryNonce;
    state = gameStateReducer(state, { type: "RETRY_LAST_REQUEST" });
    expect(state.failedRequest).toBeNull();
    expect(state.apiError).toBeNull();
    expect(state.retryNonce).toBe(previousRetryNonce + 1);

    // Succeeding initial legal moves attaches ply 0 moves.
    state = gameStateReducer(state, {
      type: "ATTACH_LEGAL_MOVES",
      input: {
        ply: 0,
        legalMoves: SAMPLE_WHITE_OPENING_MOVES,
        gameOver: null,
      },
    });
    expect(selectCurrentGameState(state).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );

    // Player plays e4, then bot_move fails.
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });
    state = gameStateReducer(state, {
      type: "RECORD_FAILED_REQUEST",
      failedRequest: {
        kind: "bot_move",
        fen: FEN_AFTER_E4,
        message: "Request failed with status 502",
      },
      gameId: state.gameId,
    });
    expect(state.failedRequest?.kind).toBe("bot_move");
    expect(state.failedRequest?.fen).toBe(FEN_AFTER_E4);

    // Retrying a bot_move clears error without bumping initial retryNonce.
    const nonceBeforeBotRetry = state.retryNonce;
    state = gameStateReducer(state, { type: "RETRY_LAST_REQUEST" });
    expect(state.failedRequest).toBeNull();
    expect(state.apiError).toBeNull();
    expect(state.retryNonce).toBe(nonceBeforeBotRetry);

    // Bot reply succeeds and restores legal moves.
    state = gameStateReducer(state, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_E4_E5,
        uciMove: "e7e5",
        sanMove: "e5",
        gameOver: null,
        legalMoves: SAMPLE_WHITE_SECOND_MOVES,
        gameId: state.gameId,
        expectedFen: FEN_AFTER_E4,
      },
    });
    expect(selectCurrentGameState(state).legalMoves).toEqual(
      SAMPLE_WHITE_SECOND_MOVES,
    );
    expect(selectGameHistory(state)).toEqual(["e4", "e5"]);
  });

  it("preserves blocking failedRequest across non-recovery actions and clears it via undo, retry, resign, or new game", () => {
    // 1. Initial failure cannot be cleared by UI/settings changes or a no-op undo.
    let initialFailure = createInitialGameState();
    initialFailure = gameStateReducer(initialFailure, {
      type: "RECORD_FAILED_REQUEST",
      failedRequest: {
        kind: "initial",
        fen: startingPosition,
        message: "Backend offline",
      },
      gameId: initialFailure.gameId,
    });
    expect(selectCanUndo(initialFailure)).toBe(false);

    initialFailure = gameStateReducer(initialFailure, {
      type: "SET_API_ERROR",
      error: null,
    });
    initialFailure = gameStateReducer(initialFailure, { type: "FLIP_BOARD" });
    initialFailure = gameStateReducer(initialFailure, {
      type: "SET_BOT_MODEL",
      botModel: "advanced",
    });
    initialFailure = gameStateReducer(initialFailure, { type: "UNDO_TURN" });
    expect(initialFailure.failedRequest).toEqual({
      kind: "initial",
      fen: startingPosition,
      message: "Backend offline",
    });

    // Resignation or starting a new game clears the blocking initial failure.
    const resignedInitial = gameStateReducer(initialFailure, {
      type: "RESIGN",
    });
    expect(resignedInitial.failedRequest).toBeNull();
    expect(resignedInitial.apiError).toBeNull();
    expect(resignedInitial.termination).toEqual({
      kind: "resignation",
      winner: "Black",
    });

    const restartedInitial = gameStateReducer(initialFailure, {
      type: "START_NEW_GAME",
    });
    expect(restartedInitial.failedRequest).toBeNull();
    expect(restartedInitial.apiError).toBeNull();

    // 2. bot_move failure persists across non-recovery actions and recovers cleanly via UNDO_TURN.
    let botFailure = createInitialGameState();
    botFailure = gameStateReducer(botFailure, {
      type: "ATTACH_LEGAL_MOVES",
      input: { ply: 0, legalMoves: SAMPLE_WHITE_OPENING_MOVES },
    });
    botFailure = gameStateReducer(botFailure, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });
    botFailure = gameStateReducer(botFailure, {
      type: "RECORD_FAILED_REQUEST",
      failedRequest: {
        kind: "bot_move",
        fen: FEN_AFTER_E4,
        message: "Backend timeout",
      },
      gameId: botFailure.gameId,
    });
    expect(selectCanUndo(botFailure)).toBe(true);
    expect(selectCurrentGameState(botFailure).legalMoves).toEqual({});

    // History navigation, orientation, model changes, and clearing apiError keep failedRequest intact.
    botFailure = gameStateReducer(botFailure, { type: "SET_VIEW_PLY", ply: 0 });
    botFailure = gameStateReducer(botFailure, { type: "FLIP_BOARD" });
    botFailure = gameStateReducer(botFailure, {
      type: "SET_BOT_MODEL",
      botModel: "beginner",
    });
    botFailure = gameStateReducer(botFailure, {
      type: "SET_API_ERROR",
      error: null,
    });
    expect(botFailure.failedRequest).toEqual({
      kind: "bot_move",
      fen: FEN_AFTER_E4,
      message: "Backend timeout",
    });

    // Undoing steps back to ply 0, clears failedRequest, and restores cached legal moves.
    const recoveredByUndo = gameStateReducer(botFailure, { type: "UNDO_TURN" });
    expect(recoveredByUndo.failedRequest).toBeNull();
    expect(recoveredByUndo.apiError).toBeNull();
    expect(recoveredByUndo.viewPly).toBeNull();
    expect(recoveredByUndo.timeline).toHaveLength(1);
    expect(selectCurrentGameState(recoveredByUndo).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );

    // 3. Post-undo legal_moves failure recovers via retry or attaching legal moves, and clears on resign/new game.
    let legalMovesFailure = createInitialGameState();
    legalMovesFailure = gameStateReducer(legalMovesFailure, {
      type: "RECORD_FAILED_REQUEST",
      failedRequest: {
        kind: "legal_moves",
        fen: startingPosition,
        message: "Request failed with status 503",
      },
      gameId: legalMovesFailure.gameId,
    });

    const retriedLegalMoves = gameStateReducer(legalMovesFailure, {
      type: "RETRY_LAST_REQUEST",
    });
    expect(retriedLegalMoves.failedRequest).toBeNull();
    expect(retriedLegalMoves.apiError).toBeNull();
    expect(retriedLegalMoves.retryNonce).toBe(legalMovesFailure.retryNonce);

    const attachedLegalMoves = gameStateReducer(legalMovesFailure, {
      type: "ATTACH_LEGAL_MOVES",
      input: {
        ply: 0,
        legalMoves: SAMPLE_WHITE_OPENING_MOVES,
        gameId: legalMovesFailure.gameId,
        expectedFen: startingPosition,
      },
    });
    expect(attachedLegalMoves.failedRequest).toBeNull();
    expect(attachedLegalMoves.apiError).toBeNull();
    expect(selectCurrentGameState(attachedLegalMoves).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );

    expect(
      gameStateReducer(legalMovesFailure, { type: "RESIGN" }).failedRequest,
    ).toBeNull();
    expect(
      gameStateReducer(legalMovesFailure, { type: "START_NEW_GAME" })
        .failedRequest,
    ).toBeNull();
  });

  it("steps back 2 plies on player's turn, 1 ply during bot's turn, and disables undo when no prior player turn exists", () => {
    // White player at ply 0: no prior player turn.
    let state = createInitialGameState({ playerColour: "White" });
    state = gameStateReducer(state, {
      type: "ATTACH_LEGAL_MOVES",
      input: { ply: 0, legalMoves: SAMPLE_WHITE_OPENING_MOVES },
    });
    expect(selectCanUndo(state)).toBe(false);
    expect(selectUndoTargetPly(state)).toBeNull();
    expect(gameStateReducer(state, { type: "UNDO_TURN" })).toBe(state);

    // After player plays e4 (bot's turn at ply 1): undo steps back 1 ply to ply 0.
    const afterE4 = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });
    expect(selectCanUndo(afterE4)).toBe(true);
    expect(selectUndoTargetPly(afterE4)).toBe(0);

    const undoneDuringBotTurn = gameStateReducer(afterE4, {
      type: "UNDO_TURN",
    });
    expect(undoneDuringBotTurn.timeline).toHaveLength(1);
    expect(undoneDuringBotTurn.timeline[0].fen).toBe(startingPosition);
    expect(selectCurrentGameState(undoneDuringBotTurn).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );

    // After bot replies e5 (player's turn at ply 2): undo steps back 2 plies to ply 0.
    const afterE4E5 = gameStateReducer(afterE4, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_E4_E5,
        uciMove: "e7e5",
        sanMove: "e5",
        gameOver: null,
        legalMoves: SAMPLE_WHITE_SECOND_MOVES,
      },
    });
    expect(selectUndoTargetPly(afterE4E5)).toBe(0);

    // Viewing history or having a termination resets cleanly on undo.
    const viewingHistoryState = gameStateReducer(
      gameStateReducer(afterE4E5, { type: "SET_VIEW_PLY", ply: 1 }),
      { type: "RESIGN" },
    );
    const undoneTwoPlies = gameStateReducer(viewingHistoryState, {
      type: "UNDO_TURN",
    });
    expect(undoneTwoPlies.timeline).toHaveLength(1);
    expect(undoneTwoPlies.viewPly).toBeNull();
    expect(undoneTwoPlies.termination).toBeNull();
    expect(selectCurrentGameState(undoneTwoPlies).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );

    // Black player: after bot opens 1. e4 at ply 1, still no prior player turn.
    let blackState = createInitialGameState({ playerColour: "Black" });
    blackState = gameStateReducer(blackState, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
        legalMoves: {
          e7: [
            {
              endSquare: "e5",
              resultingFEN: FEN_AFTER_E4_E5,
              sanMove: "e5",
              gameOver: null,
            },
          ],
        },
      },
    });
    expect(findUndoTargetPly(blackState.timeline, "Black")).toBeNull();
    expect(selectCanUndo(blackState)).toBe(false);

    // After Black plays 1... e5 (ply 2, bot's turn), undo steps back 1 ply to ply 1.
    const blackAfterE5 = gameStateReducer(blackState, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4_E5,
        uciMove: "e7e5",
        sanMove: "e5",
        gameOver: null,
      },
    });
    expect(selectUndoTargetPly(blackAfterE5)).toBe(1);

    // After bot replies 2. Nf3 (ply 3, Black's turn), undo steps back 2 plies to ply 1.
    const blackAfterNf3 = gameStateReducer(blackAfterE5, {
      type: "COMMIT_BOT_MOVE",
      move: {
        fen: FEN_AFTER_NF3,
        uciMove: "g1f3",
        sanMove: "Nf3",
        gameOver: null,
        legalMoves: {},
      },
    });
    expect(selectUndoTargetPly(blackAfterNf3)).toBe(1);
    const blackUndone = gameStateReducer(blackAfterNf3, { type: "UNDO_TURN" });
    expect(blackUndone.timeline).toHaveLength(2);
    expect(blackUndone.timeline[1].fen).toBe(FEN_AFTER_E4);
    expect(blackUndone.timeline[1].legalMoves?.e7).toHaveLength(1);
  });
});

describe("initial position and bot move async helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads initial legal moves for player turn and recovers after an initial failure", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(
        jsonResponse({
          game_over: null,
          legal_moves: [
            {
              uci_move: "e2e4",
              san_move: "e4",
              resulting_fen: FEN_AFTER_E4,
              game_over: null,
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    let state = createInitialGameState({ playerColour: "White" });

    // First attempt fails.
    await loadInitialPosition({
      fen: state.initialFen,
      playerColour: state.playerColour,
      botModel: state.botModel,
      onLegalMoves: (legalMoves, gameOver) => {
        state = gameStateReducer(state, {
          type: "ATTACH_LEGAL_MOVES",
          input: { ply: 0, legalMoves, gameOver, gameId: state.gameId },
        });
      },
      onBotMove: (move) => {
        state = gameStateReducer(state, {
          type: "COMMIT_BOT_MOVE",
          move: { ...move, gameId: state.gameId },
        });
      },
      onError: (failedRequest) => {
        state = gameStateReducer(state, {
          type: "RECORD_FAILED_REQUEST",
          failedRequest,
          gameId: state.gameId,
        });
      },
    });

    expect(state.failedRequest).toEqual({
      kind: "initial",
      fen: startingPosition,
      message: "Could not reach the chess backend (Offline).",
    });

    // Retry succeeds and attaches legal moves.
    state = gameStateReducer(state, { type: "RETRY_LAST_REQUEST" });
    await loadInitialPosition({
      fen: state.initialFen,
      playerColour: state.playerColour,
      botModel: state.botModel,
      onLegalMoves: (legalMoves, gameOver) => {
        state = gameStateReducer(state, {
          type: "ATTACH_LEGAL_MOVES",
          input: { ply: 0, legalMoves, gameOver, gameId: state.gameId },
        });
      },
      onBotMove: (move) => {
        state = gameStateReducer(state, {
          type: "COMMIT_BOT_MOVE",
          move: { ...move, gameId: state.gameId },
        });
      },
      onError: (failedRequest) => {
        state = gameStateReducer(state, {
          type: "RECORD_FAILED_REQUEST",
          failedRequest,
          gameId: state.gameId,
        });
      },
    });

    expect(state.failedRequest).toBeNull();
    expect(selectCurrentGameState(state).legalMoves).toEqual(
      SAMPLE_WHITE_OPENING_MOVES,
    );
  });

  it("handles bot-first opening without duplicates under StrictMode-style double invocation", async () => {
    const botReply = {
      game_over: null,
      uci_move: "e2e4",
      san_move: "e4",
      resulting_fen: FEN_AFTER_E4,
      resulting_legal_moves: [
        {
          uci_move: "e7e5",
          san_move: "e5",
          resulting_fen: FEN_AFTER_E4_E5,
          game_over: null,
        },
      ],
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(jsonResponse(botReply)));
    vi.stubGlobal("fetch", fetchMock);

    let state = createInitialGameState({ playerColour: "Black" });
    const controller1 = new AbortController();
    const controller2 = new AbortController();

    const thinkingTransitions: boolean[] = [];

    // Simulate StrictMode mounting, aborting first effect, and running second effect.
    const firstRun = loadInitialPosition({
      fen: state.initialFen,
      playerColour: state.playerColour,
      botModel: state.botModel,
      onLegalMoves: () => {},
      onBotMove: (move) => {
        state = gameStateReducer(state, {
          type: "COMMIT_BOT_MOVE",
          move: {
            ...move,
            gameId: state.gameId,
            expectedFen: state.initialFen,
          },
        });
      },
      onError: () => {},
      onBotThinkingChange: (thinking) => thinkingTransitions.push(thinking),
      signal: controller1.signal,
    });
    controller1.abort();

    const secondRun = loadInitialPosition({
      fen: state.initialFen,
      playerColour: state.playerColour,
      botModel: state.botModel,
      onLegalMoves: () => {},
      onBotMove: (move) => {
        state = gameStateReducer(state, {
          type: "COMMIT_BOT_MOVE",
          move: {
            ...move,
            gameId: state.gameId,
            expectedFen: state.initialFen,
          },
        });
      },
      onError: () => {},
      onBotThinkingChange: (thinking) => thinkingTransitions.push(thinking),
      signal: controller2.signal,
    });

    await Promise.all([firstRun, secondRun]);

    expect(state.timeline).toHaveLength(2);
    expect(state.timeline[0].fen).toBe(startingPosition);
    expect(state.timeline[1].sanMove).toBe("e4");
    expect(selectGameHistory(state)).toEqual(["e4"]);
    expect(thinkingTransitions[thinkingTransitions.length - 1]).toBe(false);
  });

  it("falls back to /legal_moves when bot-first custom FEN is already game over", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "No Legal Moves." }, 400))
      .mockResolvedValueOnce(
        jsonResponse({ game_over: "Black", legal_moves: [] }),
      );
    vi.stubGlobal("fetch", fetchMock);

    let state = createInitialGameState({
      playerColour: "Black",
      initialFen: FEN_FOOLS_MATE,
    });

    await loadInitialPosition({
      fen: state.initialFen,
      playerColour: state.playerColour,
      botModel: state.botModel,
      onLegalMoves: (legalMoves, gameOver) => {
        state = gameStateReducer(state, {
          type: "ATTACH_LEGAL_MOVES",
          input: { ply: 0, legalMoves, gameOver, gameId: state.gameId },
        });
      },
      onBotMove: () => {
        throw new Error("Should not commit a bot move when game is over");
      },
      onError: () => {
        throw new Error("Should not record an error for ended custom FEN");
      },
    });

    expect(state.timeline).toHaveLength(1);
    expect(state.termination).toEqual({ kind: "backend", result: "Black" });
    expect(selectGameHistory(state)).toEqual([]);
  });

  it("records bot_move failure via makeBotMove and recovers cleanly on retry", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }))
      .mockResolvedValueOnce(
        jsonResponse({
          game_over: null,
          uci_move: "e7e5",
          san_move: "e5",
          resulting_fen: FEN_AFTER_E4_E5,
          resulting_legal_moves: [
            {
              uci_move: "g1f3",
              san_move: "Nf3",
              resulting_fen: FEN_AFTER_NF3,
              game_over: null,
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    let state = createInitialGameState();
    state = gameStateReducer(state, {
      type: "COMMIT_PLAYER_MOVE",
      move: {
        fen: FEN_AFTER_E4,
        uciMove: "e2e4",
        sanMove: "e4",
        gameOver: null,
      },
    });

    // First bot move fails -> records failedRequest instead of soft-locking.
    await makeBotMove(
      FEN_AFTER_E4,
      state.botModel,
      (move) => {
        state = gameStateReducer(state, {
          type: "COMMIT_BOT_MOVE",
          move: { ...move, gameId: state.gameId, expectedFen: FEN_AFTER_E4 },
        });
      },
      (failedRequest) => {
        state = gameStateReducer(state, {
          type: "RECORD_FAILED_REQUEST",
          failedRequest,
          gameId: state.gameId,
        });
      },
    );

    expect(state.failedRequest).toEqual({
      kind: "bot_move",
      fen: FEN_AFTER_E4,
      message: "Request failed with status 502",
    });
    expect(selectCurrentGameState(state).legalMoves).toEqual({});

    // Retry triggers makeBotMove with failedRequest.fen and restores legal moves.
    const retryFen = state.failedRequest!.fen;
    state = gameStateReducer(state, { type: "RETRY_LAST_REQUEST" });
    await makeBotMove(
      retryFen,
      state.botModel,
      (move) => {
        state = gameStateReducer(state, {
          type: "COMMIT_BOT_MOVE",
          move: { ...move, gameId: state.gameId, expectedFen: retryFen },
        });
      },
      (failedRequest) => {
        state = gameStateReducer(state, {
          type: "RECORD_FAILED_REQUEST",
          failedRequest,
          gameId: state.gameId,
        });
      },
    );

    expect(state.failedRequest).toBeNull();
    expect(state.apiError).toBeNull();
    expect(selectGameHistory(state)).toEqual(["e4", "e5"]);
    expect(selectCurrentGameState(state).legalMoves).toEqual(
      SAMPLE_WHITE_SECOND_MOVES,
    );
  });

  it("suppresses makeBotMove callbacks when aborted", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new DOMException("Aborted", "AbortError"));
    vi.stubGlobal("fetch", fetchMock);

    const controller = new AbortController();
    controller.abort();

    const onSuccess = vi.fn();
    const onError = vi.fn();

    await makeBotMove(
      FEN_AFTER_E4,
      "intermediate",
      onSuccess,
      onError,
      controller.signal,
    );

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("loads fallback legal moves via POST /legal_moves and handles abort/error cleanly", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          game_over: null,
          legal_moves: [
            {
              uci_move: "e2e4",
              san_move: "e4",
              resulting_fen: FEN_AFTER_E4,
              game_over: null,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        new Response("Service Unavailable", { status: 503 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const onSuccess = vi.fn();
    const onError = vi.fn();

    await loadLegalMovesForPosition(startingPosition, onSuccess, onError);
    expect(onSuccess).toHaveBeenCalledWith(SAMPLE_WHITE_OPENING_MOVES, null);
    expect(onError).not.toHaveBeenCalled();

    await loadLegalMovesForPosition(startingPosition, onSuccess, onError);
    expect(onError).toHaveBeenCalledWith({
      kind: "legal_moves",
      fen: startingPosition,
      message: "Request failed with status 503",
    });
  });

  it("fetches a player-turn hint via POST /best_move using the advanced model and respects AbortController cancellation", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        game_over: null,
        uci_move: "g1f3",
        san_move: "Nf3",
        resulting_fen: FEN_AFTER_NF3,
        resulting_legal_moves: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const onSuccess = vi.fn();
    const onError = vi.fn();

    await fetchHintMove(FEN_AFTER_E4_E5, onSuccess, onError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body ?? "{}"))).toEqual({
      fen: FEN_AFTER_E4_E5,
      model: "advanced",
    });
    expect(onSuccess).toHaveBeenCalledWith({
      uciMove: "g1f3",
      sanMove: "Nf3",
    });
    expect(onError).not.toHaveBeenCalled();

    // Cancelled hint must suppress callbacks.
    const abortController = new AbortController();
    abortController.abort();
    fetchMock.mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));

    const cancelledSuccess = vi.fn();
    const cancelledError = vi.fn();
    await fetchHintMove(
      FEN_AFTER_E4_E5,
      cancelledSuccess,
      cancelledError,
      abortController.signal,
    );
    expect(cancelledSuccess).not.toHaveBeenCalled();
    expect(cancelledError).not.toHaveBeenCalled();
  });
});

describe("backend connectivity status classification and transitions", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("classifies network and 5xx errors as connectivity outages while ignoring 4xx and AbortError", () => {
    expect(isBackendConnectivityError(new TypeError("Failed to fetch"))).toBe(
      true,
    );
    expect(isBackendConnectivityError(new Error("Offline"))).toBe(true);
    expect(isBackendConnectivityError("unexpected")).toBe(true);
    expect(isBackendConnectivityError(new ApiError(500, "Server error"))).toBe(
      true,
    );
    expect(
      isBackendConnectivityError(
        new ApiError(502, "Request failed with status 502"),
      ),
    ).toBe(true);
    expect(
      isBackendConnectivityError(new ApiError(503, "Service Unavailable")),
    ).toBe(true);

    expect(
      isBackendConnectivityError(new ApiError(400, "Game is already over")),
    ).toBe(false);
    expect(isBackendConnectivityError(new ApiError(404, "Not found"))).toBe(
      false,
    );
    expect(isBackendConnectivityError(new ApiError(422, "Invalid FEN"))).toBe(
      false,
    );
    expect(
      isBackendConnectivityError(new DOMException("Aborted", "AbortError")),
    ).toBe(false);

    const plainAbort = new Error("Aborted");
    plainAbort.name = "AbortError";
    expect(isBackendConnectivityError(plainAbort)).toBe(false);
  });

  it("transitions shared backend health state and preserves reference stability", () => {
    let health: BackendHealthState = INITIAL_BACKEND_HEALTH;
    expect(health).toEqual({ status: "checking" });
    expect(reduceBackendHealthChecking(health)).toBe(health);

    // Recovering to healthy from checking.
    health = reduceBackendHealthHealthy(health);
    expect(health).toEqual({ status: "healthy" });
    expect(reduceBackendHealthHealthy(health)).toBe(health);

    // 4xx client error does not mark the engine offline.
    expect(
      reduceBackendHealthError(health, new ApiError(400, "Invalid FEN")),
    ).toBe(health);

    // Mid-game 502 marks the engine offline.
    health = reduceBackendHealthError(
      health,
      new ApiError(502, "Request failed with status 502"),
    );
    expect(health).toEqual({
      status: "offline",
      error: "Request failed with status 502",
    });
    expect(
      reduceBackendHealthOffline(health, "Request failed with status 502"),
    ).toBe(health);

    // Blank offline error message falls back to default copy.
    const fallbackOffline = reduceBackendHealthOffline(health, "   ");
    expect(fallbackOffline).toEqual({
      status: "offline",
      error: "Could not reach the chess backend.",
    });

    // Manual re-check enters checking, and live success recovers to healthy.
    health = reduceBackendHealthChecking(health);
    expect(health).toEqual({ status: "checking" });
    health = reduceBackendHealthHealthy(health);
    expect(health).toEqual({ status: "healthy" });
  });

  it("updates backend health from live gameplay API failures and recoveries", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      // 1. Mid-game bot move fails with 502 outage.
      .mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }))
      // 2. Retried bot move succeeds once backend is back.
      .mockResolvedValueOnce(
        jsonResponse({
          game_over: null,
          uci_move: "e7e5",
          san_move: "e5",
          resulting_fen: FEN_AFTER_E4_E5,
          resulting_legal_moves: [],
        }),
      )
      // 3. Hint fails with 400 (non-outage) -> stays healthy.
      .mockResolvedValueOnce(jsonResponse({ error: "Invalid FEN" }, 400))
      // 4. Hint fails with network error -> marks offline.
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      // 5. Fallback /legal_moves succeeds -> recovers to healthy.
      .mockResolvedValueOnce(
        jsonResponse({
          game_over: null,
          legal_moves: [
            {
              uci_move: "e2e4",
              san_move: "e4",
              resulting_fen: FEN_AFTER_E4,
              game_over: null,
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    let health: BackendHealthState = reduceBackendHealthHealthy(
      INITIAL_BACKEND_HEALTH,
    );

    // 1. Mid-game 502 on /best_move flips healthy -> offline.
    await makeBotMove(
      FEN_AFTER_E4,
      "intermediate",
      () => {
        health = reduceBackendHealthHealthy(health);
      },
      () => {},
      undefined,
      (err) => {
        health = reduceBackendHealthError(health, err);
      },
    );
    expect(health).toEqual({
      status: "offline",
      error: "Request failed with status 502",
    });

    // 2. Live gameplay recovery flips offline -> healthy.
    await makeBotMove(
      FEN_AFTER_E4,
      "intermediate",
      () => {
        health = reduceBackendHealthHealthy(health);
      },
      () => {},
      undefined,
      (err) => {
        health = reduceBackendHealthError(health, err);
      },
    );
    expect(health).toEqual({ status: "healthy" });

    // 3. 400 on hint keeps backend healthy.
    await fetchHintMove(
      FEN_AFTER_E4_E5,
      () => {
        health = reduceBackendHealthHealthy(health);
      },
      () => {},
      undefined,
      (err) => {
        health = reduceBackendHealthError(health, err);
      },
    );
    expect(health).toEqual({ status: "healthy" });

    // 4. Network error on hint marks backend offline.
    await fetchHintMove(
      FEN_AFTER_E4_E5,
      () => {
        health = reduceBackendHealthHealthy(health);
      },
      () => {},
      undefined,
      (err) => {
        health = reduceBackendHealthError(health, err);
      },
    );
    expect(health).toEqual({
      status: "offline",
      error: "Could not reach the chess backend (Failed to fetch).",
    });

    // 5. /legal_moves recovery marks backend healthy again.
    await loadLegalMovesForPosition(
      startingPosition,
      () => {
        health = reduceBackendHealthHealthy(health);
      },
      () => {},
      undefined,
      (err) => {
        health = reduceBackendHealthError(health, err);
      },
    );
    expect(health).toEqual({ status: "healthy" });
  });

  it("suppresses onApiError when aborted and handles loadInitialPosition fallback errors", async () => {
    const abortController = new AbortController();
    abortController.abort();
    const abortedFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
    vi.stubGlobal("fetch", abortedFetch);

    const onApiError = vi.fn();
    await makeBotMove(
      FEN_AFTER_E4,
      "intermediate",
      vi.fn(),
      vi.fn(),
      abortController.signal,
      onApiError,
    );
    expect(onApiError).not.toHaveBeenCalled();

    // When /best_move returns 400 on game-over custom FEN and fallback /legal_moves succeeds,
    // onApiError is not called and onLegalMoves succeeds.
    const fallbackSuccessFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "No Legal Moves." }, 400))
      .mockResolvedValueOnce(
        jsonResponse({ game_over: "Black", legal_moves: [] }),
      );
    vi.stubGlobal("fetch", fallbackSuccessFetch);

    const onLegalMoves = vi.fn();
    await loadInitialPosition({
      fen: FEN_FOOLS_MATE,
      playerColour: "Black",
      botModel: "intermediate",
      onLegalMoves,
      onBotMove: vi.fn(),
      onError: vi.fn(),
      onApiError,
    });
    expect(onLegalMoves).toHaveBeenCalledTimes(1);
    expect(onApiError).not.toHaveBeenCalled();

    // When fallback /legal_moves fails with 503, onApiError receives the 503 ApiError.
    const fallbackOutageFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "No Legal Moves." }, 400))
      .mockResolvedValueOnce(
        new Response("Service Unavailable", { status: 503 }),
      );
    vi.stubGlobal("fetch", fallbackOutageFetch);

    let health: BackendHealthState = reduceBackendHealthHealthy(
      INITIAL_BACKEND_HEALTH,
    );
    await loadInitialPosition({
      fen: FEN_FOOLS_MATE,
      playerColour: "Black",
      botModel: "intermediate",
      onLegalMoves: vi.fn(),
      onBotMove: vi.fn(),
      onError: vi.fn(),
      onApiError: (err) => {
        health = reduceBackendHealthError(health, err);
      },
    });
    expect(health).toEqual({
      status: "offline",
      error: "Request failed with status 503",
    });
  });
});

describe("toggleable hint state and per-position in-memory cache", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("hides any visible hint, re-displays cached hints without refetching, and scopes cache by (gameId, ply, fen)", () => {
    const cache = new Map<string, HintSuggestion>();
    const target: HintCacheKey = {
      gameId: 1,
      ply: 2,
      fen: FEN_AFTER_E4_E5,
    };

    // Uncached and hidden -> fetch
    expect(
      resolveHintToggle({
        activeHint: null,
        canRequestHint: true,
        hintLoading: false,
        target,
        cache,
      }),
    ).toEqual({ action: "fetch" });

    // In-flight -> cancel (even if canRequestHint has become false)
    expect(
      resolveHintToggle({
        activeHint: null,
        canRequestHint: true,
        hintLoading: true,
        target,
        cache,
      }),
    ).toEqual({ action: "cancel" });
    expect(
      resolveHintToggle({
        activeHint: null,
        canRequestHint: false,
        hintLoading: true,
        target,
        cache,
      }),
    ).toEqual({ action: "cancel" });

    // Unavailable turn while idle -> noop
    expect(
      resolveHintToggle({
        activeHint: null,
        canRequestHint: false,
        hintLoading: false,
        target,
        cache,
      }),
    ).toEqual({ action: "noop" });

    // Store suggestion in cache and display it
    cache.set(createHintCacheKey(target), { uciMove: "g1f3", sanMove: "Nf3" });
    const visibleHint: ActiveHintState = {
      ...target,
      uciMove: "g1f3",
      sanMove: "Nf3",
    };

    // Clicking Hint while visible hides immediately
    expect(
      resolveHintToggle({
        activeHint: visibleHint,
        canRequestHint: true,
        hintLoading: false,
        target,
        cache,
      }),
    ).toEqual({ action: "hide" });

    // Toggling back on for the same (gameId, ply, fen) hits cache
    expect(
      resolveHintToggle({
        activeHint: null,
        canRequestHint: true,
        hintLoading: false,
        target,
        cache,
      }),
    ).toEqual({ action: "show_cached", hint: visibleHint });

    // Any change to gameId, ply, or fen misses the cache and fetches
    const cacheMissTargets: HintCacheKey[] = [
      { ...target, gameId: 2 },
      { ...target, ply: 4 },
      { ...target, fen: FEN_AFTER_E4 },
    ];
    for (const missTarget of cacheMissTargets) {
      expect(
        resolveHintToggle({
          activeHint: null,
          canRequestHint: true,
          hintLoading: false,
          target: missTarget,
          cache,
        }),
      ).toEqual({ action: "fetch" });
    }
  });

  it("always requests model='advanced' and issues zero duplicate POST /best_move requests across show -> hide -> show on the same position", async () => {
    const requestedModels: string[] = [];
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          fen: string;
          model: string;
        };
        requestedModels.push(body.model);
        return jsonResponse(
          body.fen === FEN_AFTER_E4_E5
            ? {
                game_over: null,
                uci_move: "g1f3",
                san_move: "Nf3",
                resulting_fen: FEN_AFTER_NF3,
                resulting_legal_moves: [],
              }
            : {
                game_over: null,
                uci_move: "f1c4",
                san_move: "Bc4",
                resulting_fen: FEN_AFTER_NF3,
                resulting_legal_moves: [],
              },
        );
      });
    vi.stubGlobal("fetch", fetchMock);

    const cache = new Map<string, HintSuggestion>();
    const state: { activeHint: ActiveHintState | null } = { activeHint: null };

    const runToggle = async (target: HintCacheKey) => {
      const decision = resolveHintToggle({
        activeHint: state.activeHint,
        canRequestHint: true,
        hintLoading: false,
        target,
        cache,
      });
      if (decision.action === "hide") {
        state.activeHint = null;
      } else if (decision.action === "show_cached") {
        state.activeHint = decision.hint;
      } else if (decision.action === "fetch") {
        await fetchHintMove(
          target.fen,
          (suggestion) => {
            cache.set(createHintCacheKey(target), suggestion);
            state.activeHint = { ...target, ...suggestion };
          },
          vi.fn(),
        );
      }
    };

    const positionTarget: HintCacheKey = {
      gameId: 1,
      ply: 2,
      fen: FEN_AFTER_E4_E5,
    };

    // 1st click: fetches from advanced model and displays Nf3
    await runToggle(positionTarget);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestedModels).toEqual(["advanced"]);
    expect(state.activeHint?.sanMove).toBe("Nf3");

    // 2nd click: hides immediately
    await runToggle(positionTarget);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state.activeHint).toBeNull();

    // 3rd click: re-displays Nf3 from cache with zero network request
    await runToggle(positionTarget);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state.activeHint?.sanMove).toBe("Nf3");

    // Hide and move to a different ply/position: fetches again from advanced model
    await runToggle(positionTarget);
    expect(state.activeHint).toBeNull();
    await runToggle({ gameId: 1, ply: 4, fen: FEN_AFTER_NF3 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestedModels).toEqual(["advanced", "advanced"]);
    expect(state.activeHint?.sanMove).toBe("Bc4");
  });
});
