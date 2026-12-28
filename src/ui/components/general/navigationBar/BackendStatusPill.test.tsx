// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BestMoveResponse,
  LegalMovesResponse,
} from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { useGameVisuals } from "../../../context/GameVisualsContext";
import { GameVisualsProvider } from "../../../context/GameVisualsProvider";
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import GameSidebar from "../../game/panels/GameSidebar";
import BackendStatusPill from "./BackendStatusPill";

const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const FEN_AFTER_E4_E5 =
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2";

const INITIAL_LEGAL_MOVES_PAYLOAD: LegalMovesResponse = {
  game_over: null,
  legal_moves: [
    {
      uci_move: "e2e4",
      san_move: "e4",
      resulting_fen: FEN_AFTER_E4,
      game_over: null,
    },
  ],
};

const BOT_REPLY_E5_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "e7e5",
  san_move: "e5",
  resulting_fen: FEN_AFTER_E4_E5,
  resulting_legal_moves: [
    {
      uci_move: "g1f3",
      san_move: "Nf3",
      resulting_fen:
        "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
      game_over: null,
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createAbortableDeferredResponse(signal?: AbortSignal | null) {
  let resolve!: (response: Response) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<Response>((res, rej) => {
    resolve = res;
    reject = rej;
    signal?.addEventListener(
      "abort",
      () => {
        rej(new DOMException("The operation was aborted.", "AbortError"));
      },
      { once: true },
    );
  });
  return { promise, resolve, reject };
}

const GameplayDriver: React.FC = () => {
  const { commitPlayerMove } = useGameSettings();
  const { requestBotMove } = useGameVisuals();

  return (
    <button
      type="button"
      onClick={() => {
        commitPlayerMove({
          fen: FEN_AFTER_E4,
          uciMove: "e2e4",
          sanMove: "e4",
          gameOver: null,
        });
        requestBotMove(FEN_AFTER_E4);
      }}
    >
      Play e4
    </button>
  );
};

function renderStandalonePill() {
  return render(
    <GameSettingsProvider>
      <BackendStatusPill />
    </GameSettingsProvider>,
  );
}

function renderPillWithGameplay() {
  return render(
    <UiPreferencesProvider
      initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
    >
      <GameSettingsProvider>
        <BackendStatusPill />
        <GameVisualsProvider>
          <GameplayDriver />
          <GameSidebar />
        </GameVisualsProvider>
      </GameSettingsProvider>
    </UiPreferencesProvider>,
  );
}

describe("BackendStatusPill", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("performs the initial health check, exposes live status outside the button, and supports manual re-check", async () => {
    const user = userEvent.setup();
    const healthDeferreds: Array<
      ReturnType<typeof createAbortableDeferredResponse>
    > = [];

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        const deferred = createAbortableDeferredResponse(init?.signal);
        healthDeferreds.push(deferred);
        return deferred.promise;
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderStandalonePill();

    // Starts in checking state with polite live region rendered as a sibling outside the button
    const checkingButton = screen.getByRole("button", { name: "Connecting…" });
    const statusRegion = screen.getByRole("status");
    expect(checkingButton).toHaveAttribute("data-backend-status", "checking");
    expect(checkingButton).toHaveAttribute("aria-busy", "true");
    expect(statusRegion).toHaveTextContent("Connecting…");
    expect(checkingButton.contains(statusRegion)).toBe(false);

    // Clicking while a check is already in-flight is ignored
    await user.click(checkingButton);
    expect(healthDeferreds).toHaveLength(1);

    await act(async () => {
      healthDeferreds[0].resolve(jsonResponse({ status: "ok" }));
    });

    const readyButton = await screen.findByRole("button", {
      name: "Engine Ready",
    });
    expect(readyButton).toHaveAttribute("data-backend-status", "healthy");
    expect(readyButton).toHaveAttribute("aria-busy", "false");
    expect(screen.getByRole("status")).toHaveTextContent("Engine Ready");

    // Manual re-check while healthy flips to checking, then offline on unexpected health payload
    await user.click(readyButton);
    expect(healthDeferreds).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Connecting…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );

    await act(async () => {
      healthDeferreds[1].resolve(jsonResponse({ status: "degraded" }));
    });

    const offlineButton = await screen.findByRole("button", {
      name: "Engine Offline — Retry",
    });
    expect(offlineButton).toHaveAttribute("data-backend-status", "offline");
    expect(offlineButton).toHaveAttribute("aria-busy", "false");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Engine Offline — Retry",
    );
  });

  it("flips from healthy to offline on mid-game 5xx and network failures, while keeping healthy on 4xx", async () => {
    const user = userEvent.setup();
    let bestMoveAttempt = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        bestMoveAttempt += 1;
        if (bestMoveAttempt === 1) {
          // 4xx on Hint must not be treated as a backend connectivity outage
          return jsonResponse({ error: "Invalid position" }, 400);
        }
        if (bestMoveAttempt === 2) {
          return jsonResponse({ error: "Service unavailable" }, 503);
        }
        if (bestMoveAttempt === 3) {
          throw new TypeError("Failed to fetch");
        }
        return jsonResponse(BOT_REPLY_E5_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPillWithGameplay();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    // 1. 4xx response on Hint leaves status pill healthy
    await user.click(screen.getByRole("button", { name: "Hint" }));
    await waitFor(() => {
      expect(bestMoveAttempt).toBe(1);
    });
    expect(
      screen.getByRole("button", { name: "Engine Ready" }),
    ).toHaveAttribute("data-backend-status", "healthy");

    // 2. Mid-game 503 on POST /best_move flips pill to offline
    await user.click(screen.getByRole("button", { name: "Play e4" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-error-kind", "bot_move");
    expect(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    ).toHaveAttribute("data-backend-status", "offline");

    // 3. Re-mark healthy via manual pill click? Instead, recover via sidebar Undo + healthy re-check,
    // then trigger a network failure (TypeError) to verify network errors also flip to offline.
    await user.click(within(alert).getByRole("button", { name: /undo move/i }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
    });

    await user.click(screen.getByRole("button", { name: "Play e4" }));

    await screen.findByRole("alert");
    expect(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    ).toHaveAttribute("data-backend-status", "offline");
  });

  it("recovers automatically from offline to healthy when a late live gameplay request succeeds", async () => {
    const user = userEvent.setup();
    let legalMovesDeferred: ReturnType<
      typeof createAbortableDeferredResponse
    > | null = null;
    let bestMoveCalls = 0;

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        // Initial health check fails while the backend is still booting
        return Promise.reject(new TypeError("Failed to fetch"));
      }
      if (url.endsWith("/legal_moves")) {
        legalMovesDeferred = createAbortableDeferredResponse(init?.signal);
        return legalMovesDeferred.promise;
      }
      if (url.endsWith("/best_move")) {
        bestMoveCalls += 1;
        if (bestMoveCalls === 1) {
          return Promise.resolve(jsonResponse({ error: "Gateway error" }, 502));
        }
        return Promise.resolve(jsonResponse(BOT_REPLY_E5_PAYLOAD));
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPillWithGameplay();

    // Initial /health_check fails first -> pill reports offline while /legal_moves is still pending
    expect(
      await screen.findByRole("button", { name: "Engine Offline — Retry" }),
    ).toHaveAttribute("data-backend-status", "offline");

    // Late startup: /legal_moves succeeds without clicking the pill -> pill automatically flips to healthy
    await act(async () => {
      legalMovesDeferred?.resolve(jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD));
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
      expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
    });

    // Mid-game 502 flips pill offline again; recovering via GameSidebar's Retry flips pill back to healthy
    await user.click(screen.getByRole("button", { name: "Play e4" }));
    const alert = await screen.findByRole("alert");
    expect(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    ).toHaveAttribute("data-backend-status", "offline");

    await user.click(within(alert).getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
      expect(
        screen.getByRole("button", { name: "Move 1, Black: e5" }),
      ).toBeInTheDocument();
    });
  });

  it("auto-retries a blocked initial failedRequest in one click when Engine Offline — Retry succeeds", async () => {
    const user = userEvent.setup();
    let healthCalls = 0;
    let legalMovesCalls = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        healthCalls += 1;
        if (healthCalls === 1) {
          throw new TypeError("Connection refused");
        }
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        legalMovesCalls += 1;
        if (legalMovesCalls === 1) {
          throw new TypeError("Connection refused");
        }
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPillWithGameplay();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-error-kind", "initial");
    const retryPill = await screen.findByRole("button", {
      name: "Engine Offline — Retry",
    });
    expect(retryPill).toHaveAttribute("data-backend-status", "offline");

    // One-click Retry on the status pill checks health and immediately retries the blocked initial /legal_moves
    await user.click(retryPill);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
    });
    expect(healthCalls).toBe(2);
    expect(legalMovesCalls).toBe(2);
    expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
  });

  it("auto-retries a blocked mid-game bot_move only after the pill health check recovers", async () => {
    const user = userEvent.setup();
    let healthCalls = 0;
    let bestMoveCalls = 0;

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        healthCalls += 1;
        if (healthCalls === 1) {
          return jsonResponse({ status: "ok" });
        }
        if (healthCalls === 2) {
          // Still offline on first Retry click -> must NOT re-trigger /best_move
          return jsonResponse({ error: "Still starting" }, 503);
        }
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        bestMoveCalls += 1;
        if (bestMoveCalls === 1) {
          return jsonResponse({ error: "Engine crashed" }, 500);
        }
        return jsonResponse(BOT_REPLY_E5_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderPillWithGameplay();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    // Mid-game bot move fails -> pill flips offline and sidebar shows Bot Move Failed
    await user.click(screen.getByRole("button", { name: "Play e4" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-error-kind", "bot_move");
    expect(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    ).toHaveAttribute("data-backend-status", "offline");
    expect(bestMoveCalls).toBe(1);

    // 1st click on "Engine Offline — Retry" fails health check -> blocked bot_move is not retried yet
    await user.click(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    );
    await waitFor(() => {
      expect(healthCalls).toBe(2);
      expect(
        screen.getByRole("button", { name: "Engine Offline — Retry" }),
      ).toHaveAttribute("data-backend-status", "offline");
    });
    expect(bestMoveCalls).toBe(1);
    expect(screen.getByRole("alert")).toHaveAttribute(
      "data-error-kind",
      "bot_move",
    );

    // 2nd click on "Engine Offline — Retry" succeeds -> automatically retries POST /best_move and completes bot turn
    await user.click(
      screen.getByRole("button", { name: "Engine Offline — Retry" }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toHaveAttribute("data-backend-status", "healthy");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Move 1, Black: e5" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Your Turn · White")).toBeInTheDocument();
    });
    expect(healthCalls).toBe(3);
    expect(bestMoveCalls).toBe(2);
  });
});
