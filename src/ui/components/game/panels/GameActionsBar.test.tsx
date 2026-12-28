// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BestMoveResponse,
  BotModel,
  LegalMovesResponse,
} from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { GameVisualsProvider } from "../../../context/GameVisualsProvider";
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import { startingPosition } from "../../../utils/constants";
import Game from "../Game";
import GameActionsBar from "./GameActionsBar";

const FEN_AFTER_NF3 =
  "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1";
const FEN_AFTER_E4 =
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";

const INITIAL_LEGAL_MOVES_PAYLOAD: LegalMovesResponse = {
  game_over: null,
  legal_moves: [
    {
      uci_move: "g1f3",
      san_move: "Nf3",
      resulting_fen: FEN_AFTER_NF3,
      game_over: null,
    },
    {
      uci_move: "e2e4",
      san_move: "e4",
      resulting_fen: FEN_AFTER_E4,
      game_over: null,
    },
  ],
};

const HINT_NF3_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "g1f3",
  san_move: "Nf3",
  resulting_fen: FEN_AFTER_NF3,
  resulting_legal_moves: [],
};

const HINT_E4_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "e2e4",
  san_move: "e4",
  resulting_fen: FEN_AFTER_E4,
  resulting_legal_moves: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const ActionsBarInspector: React.FC = () => {
  const { apiError, botModel, setBotModel, termination } = useGameSettings();
  return (
    <div>
      <span data-testid="api-error">{apiError ?? ""}</span>
      <span data-testid="bot-model">{botModel}</span>
      <span data-testid="termination">{termination?.kind ?? ""}</span>
      <button type="button" onClick={() => setBotModel("beginner")}>
        Switch to Beginner
      </button>
      <button type="button" onClick={() => setBotModel("advanced")}>
        Switch to Advanced
      </button>
    </div>
  );
};

function renderActionsBar() {
  return render(
    <UiPreferencesProvider
      initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
    >
      <GameSettingsProvider>
        <GameVisualsProvider>
          <ActionsBarInspector />
          <GameActionsBar />
        </GameVisualsProvider>
      </GameSettingsProvider>
    </UiPreferencesProvider>,
  );
}

describe("GameActionsBar", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("always routes Hint requests to the advanced model and reuses the in-memory cache across difficulty switches", async () => {
    const user = userEvent.setup();
    const requestedPayloads: Array<{ fen: string; model: BotModel }> = [];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          fen: string;
          model: BotModel;
        };
        requestedPayloads.push(body);
        return jsonResponse(
          body.model === "advanced" ? HINT_E4_PAYLOAD : HINT_NF3_PAYLOAD,
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderActionsBar();

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });
    expect(hintButton).toHaveAttribute("aria-pressed", "false");

    // Switch opponent difficulty to Beginner first; Hint must still request "advanced".
    await user.click(
      screen.getByRole("button", { name: "Switch to Beginner" }),
    );
    expect(screen.getByTestId("bot-model")).toHaveTextContent("beginner");

    // 1st click: fetches from POST /best_move with model: "advanced"
    await user.click(hintButton);

    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-pressed", "true");
    });
    expect(hintButton).toHaveAttribute("data-hint-active", "true");
    expect(hintButton).toHaveAttribute("aria-label", "Hint: e4");
    expect(hintButton).toHaveAttribute("title", "Hide hint · Suggested: e4");
    expect(requestedPayloads).toEqual([
      { fen: startingPosition, model: "advanced" },
    ]);

    // Switching opponent difficulty while an advanced Hint is visible keeps it visible
    await user.click(
      screen.getByRole("button", { name: "Switch to Advanced" }),
    );
    expect(screen.getByTestId("bot-model")).toHaveTextContent("advanced");
    expect(hintButton).toHaveAttribute("aria-pressed", "true");
    expect(hintButton).toHaveAttribute("aria-label", "Hint: e4");

    // 2nd click: hides active hint without fetching
    await user.click(hintButton);
    expect(hintButton).toHaveAttribute("aria-pressed", "false");
    expect(hintButton).not.toHaveAttribute("data-hint-active");
    expect(hintButton).toHaveAttribute("title", "Show best move hint");
    expect(requestedPayloads).toHaveLength(1);

    // 3rd click on same ply after another opponent difficulty switch: restores from cache with zero network calls
    await user.click(
      screen.getByRole("button", { name: "Switch to Beginner" }),
    );
    await user.click(hintButton);
    expect(hintButton).toHaveAttribute("aria-pressed", "true");
    expect(hintButton).toHaveAttribute("aria-label", "Hint: e4");
    expect(requestedPayloads).toHaveLength(1);
  });

  it("keeps an in-flight advanced Hint request running if opponent difficulty changes before it resolves", async () => {
    const user = userEvent.setup();
    let resolveHintFetch: ((response: Response) => void) | undefined;
    let capturedSignal: AbortSignal | undefined;
    const requestedModels: BotModel[] = [];

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return Promise.resolve(jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD));
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          model: BotModel;
        };
        requestedModels.push(body.model);
        capturedSignal = init?.signal ?? undefined;
        return new Promise<Response>((resolve, reject) => {
          resolveHintFetch = resolve;
          init?.signal?.addEventListener(
            "abort",
            () => {
              reject(
                new DOMException("The operation was aborted.", "AbortError"),
              );
            },
            { once: true },
          );
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderActionsBar();

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });

    await user.click(hintButton);
    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-busy", "true");
    });
    expect(requestedModels).toEqual(["advanced"]);
    expect(capturedSignal?.aborted).toBe(false);

    // Changing opponent difficulty mid-flight must not abort the advanced hint request
    await user.click(
      screen.getByRole("button", { name: "Switch to Advanced" }),
    );
    expect(capturedSignal?.aborted).toBe(false);
    expect(hintButton).toHaveAttribute("aria-busy", "true");

    resolveHintFetch?.(jsonResponse(HINT_E4_PAYLOAD));

    await waitFor(() => {
      expect(hintButton).not.toHaveAttribute("aria-busy");
      expect(hintButton).toHaveAttribute("aria-pressed", "true");
      expect(hintButton).toHaveAttribute("aria-label", "Hint: e4");
    });
  });

  it("aborts an in-flight advanced Hint request when pressing Escape", async () => {
    const user = userEvent.setup();
    let capturedSignal: AbortSignal | undefined;
    const requestedModels: BotModel[] = [];

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return Promise.resolve(jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD));
      }
      if (url.endsWith("/best_move")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          model: BotModel;
        };
        requestedModels.push(body.model);
        capturedSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => {
              const abortErr = new DOMException(
                "The operation was aborted.",
                "AbortError",
              );
              reject(abortErr);
            },
            { once: true },
          );
        });
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <UiPreferencesProvider
        initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
      >
        <GameSettingsProvider>
          <GameVisualsProvider>
            <Game />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });

    await user.click(hintButton);

    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-busy", "true");
      expect(hintButton).toHaveTextContent("Hint…");
    });
    expect(requestedModels).toEqual(["advanced"]);
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(false);

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(hintButton).not.toHaveAttribute("aria-busy");
      expect(hintButton).toHaveTextContent("Hint");
    });
    expect(capturedSignal?.aborted).toBe(true);
    expect(hintButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("aborts an in-flight advanced Hint request when clicking the spinning Hint button again", async () => {
    const user = userEvent.setup();
    const signals: AbortSignal[] = [];
    let bestMoveCallCount = 0;

    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const url = String(input);
      if (url.endsWith("/legal_moves")) {
        return Promise.resolve(jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD));
      }
      if (url.endsWith("/best_move")) {
        bestMoveCallCount += 1;
        if (init?.signal) {
          signals.push(init.signal);
        }
        if (bestMoveCallCount === 1) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => {
                reject(
                  new DOMException("The operation was aborted.", "AbortError"),
                );
              },
              { once: true },
            );
          });
        }
        return Promise.resolve(jsonResponse(HINT_E4_PAYLOAD));
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <UiPreferencesProvider
        initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
      >
        <GameSettingsProvider>
          <GameVisualsProvider>
            <ActionsBarInspector />
            <Game />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    const hintButton = screen.getByRole("button", { name: "Hint" });
    await waitFor(() => {
      expect(hintButton).not.toBeDisabled();
    });

    // 1st click: starts pending Hint request; button remains clickable to cancel
    await user.click(hintButton);

    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-busy", "true");
      expect(hintButton).toHaveTextContent("Hint…");
    });
    expect(hintButton).not.toBeDisabled();
    expect(hintButton).toHaveAttribute("title", "Cancel hint request");
    expect(hintButton).toHaveAttribute("aria-label", "Cancel hint request");
    expect(hintButton).toHaveAccessibleName("Cancel hint request");
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(false);

    // 2nd click while loading: aborts in-flight request without surfacing an error toast
    await user.click(hintButton);

    await waitFor(() => {
      expect(hintButton).not.toHaveAttribute("aria-busy");
      expect(hintButton).toHaveTextContent("Hint");
    });
    expect(signals[0]?.aborted).toBe(true);
    expect(hintButton).toHaveAttribute("aria-pressed", "false");
    expect(hintButton).toHaveAttribute("title", "Show best move hint");
    expect(hintButton).toHaveAttribute("aria-label", "Hint");
    expect(hintButton).toHaveAccessibleName("Hint");
    expect(screen.getByTestId("api-error")).toHaveTextContent("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Subsequent click fetches cleanly since cancelled request was not cached
    await user.click(hintButton);

    await waitFor(() => {
      expect(hintButton).toHaveAttribute("aria-pressed", "true");
      expect(hintButton).toHaveAttribute("aria-label", "Hint: e4");
    });
    expect(bestMoveCallCount).toBe(2);
  });

  it("toggles board flip and guards resignation behind an inline confirmation row", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderActionsBar();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    const flipButton = screen.getByRole("button", { name: "Flip" });
    expect(flipButton).toHaveAttribute("aria-pressed", "false");
    await user.click(flipButton);
    expect(flipButton).toHaveAttribute("aria-pressed", "true");
    await user.click(flipButton);
    expect(flipButton).toHaveAttribute("aria-pressed", "false");

    // Start resign then cancel via Escape
    await user.click(screen.getByRole("button", { name: "Resign" }));
    expect(
      screen.getByRole("group", { name: "Confirm resignation" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("group", { name: "Confirm resignation" }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("termination")).toHaveTextContent("");

    // Start resign and confirm
    await user.click(screen.getByRole("button", { name: "Resign" }));
    await user.click(screen.getByRole("button", { name: /confirm\?/i }));

    expect(screen.getByTestId("termination")).toHaveTextContent("resignation");
    expect(screen.getByRole("button", { name: "Resign" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hint" })).toBeDisabled();
  });

  it("copies FEN and PGN to clipboard and surfaces clipboard write errors", async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      if (String(input).endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderActionsBar();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    // Primary split button copies FEN
    await user.click(screen.getByRole("button", { name: "Copy FEN" }));
    expect(writeTextSpy).toHaveBeenCalledWith(startingPosition);
    expect(
      screen.getByRole("button", { name: "FEN Copied" }),
    ).toBeInTheDocument();

    // Dropdown menu copies PGN
    await user.click(screen.getByRole("button", { name: "Copy FEN or PGN" }));
    const copyPgnItem = await screen.findByRole("menuitem", {
      name: /copy pgn/i,
    });
    await user.click(copyPgnItem);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "PGN Copied" }),
      ).toBeInTheDocument();
    });
    expect(writeTextSpy).toHaveBeenLastCalledWith(
      expect.stringContaining('[White "Player"]'),
    );

    // Rejected clipboard write surfaces user-facing error
    writeTextSpy.mockRejectedValueOnce(new Error("Clipboard denied"));
    await user.click(screen.getByRole("button", { name: "PGN Copied" }));

    await waitFor(() => {
      expect(screen.getByTestId("api-error")).toHaveTextContent(
        "Could not copy to clipboard.",
      );
    });
    expect(
      screen.getByRole("button", { name: "Copy FEN" }),
    ).toBeInTheDocument();
  });
});
