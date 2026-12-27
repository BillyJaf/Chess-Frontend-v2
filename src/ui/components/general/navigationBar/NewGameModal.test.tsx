// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../../../App";
import type {
  BestMoveResponse,
  LegalMovesResponse,
  ValidateFenResponse,
} from "../../../../api/types";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { UiPreferencesProvider } from "../../../context/UiPreferencesContext";
import { startingPosition } from "../../../utils/constants";
import { POSITION_PRESETS } from "../../../utils/presets";
import NewGameModal from "./NewGameModal";

const CUSTOM_ENDGAME_FEN = "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1";
const MATE_IN_2_PRESET = POSITION_PRESETS.find((p) => p.id === "mate-in-2")!;

const INITIAL_LEGAL_MOVES_PAYLOAD: LegalMovesResponse = {
  game_over: null,
  legal_moves: [
    {
      uci_move: "e2e4",
      san_move: "e4",
      resulting_fen:
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
      game_over: null,
    },
  ],
};

const BOT_OPENING_MOVE_PAYLOAD: BestMoveResponse = {
  game_over: null,
  uci_move: "e2e4",
  san_move: "e4",
  resulting_fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  resulting_legal_moves: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const StandaloneModalHarness: React.FC<{ initialOpen?: boolean }> = ({
  initialOpen = true,
}) => {
  const [open, setOpen] = useState(initialOpen);
  const { playerColour, botModel, initialFen, gameId, startNewGame } =
    useGameSettings();

  return (
    <div>
      <span data-testid="state-colour">{playerColour}</span>
      <span data-testid="state-model">{botModel}</span>
      <span data-testid="state-fen">{initialFen}</span>
      <span data-testid="state-game-id">{gameId}</span>
      <button type="button" onClick={() => setOpen(true)}>
        Open Modal
      </button>
      <button
        type="button"
        onClick={() =>
          startNewGame({
            initialFen: CUSTOM_ENDGAME_FEN,
            playerColour: "White",
            botModel: "intermediate",
          })
        }
      >
        Load Custom Game
      </button>
      <NewGameModal modalOpen={open} setModalOpen={setOpen} />
    </div>
  );
};

function renderStandaloneModal(initialOpen = true) {
  return render(
    <UiPreferencesProvider
      initialPreferences={{ soundEnabled: false, animationsEnabled: false }}
    >
      <GameSettingsProvider>
        <StandaloneModalHarness initialOpen={initialOpen} />
      </GameSettingsProvider>
    </UiPreferencesProvider>,
  );
}

describe("NewGameModal", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("mounts only a single NewGameModal across header, N shortcut, GameOverModal, and GameSidebar triggers", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      if (url.endsWith("/best_move")) {
        return jsonResponse(BOT_OPENING_MOVE_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Hint" })).not.toBeDisabled();
    });

    // 1. Header New Game button -> single dialog
    const headerBanner = screen.getByRole("banner");
    await user.click(
      within(headerBanner).getByRole("button", { name: "New Game" }),
    );
    let dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(1);
    expect(
      within(dialogs[0]).getByRole("heading", { name: "New Game" }),
    ).toBeInTheDocument();

    await user.click(within(dialogs[0]).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // 2. Keyboard shortcut "N" -> single dialog
    await user.keyboard("n");
    dialogs = await screen.findAllByRole("dialog");
    expect(dialogs).toHaveLength(1);
    expect(
      within(dialogs[0]).getByRole("heading", { name: "New Game" }),
    ).toBeInTheDocument();

    await user.click(within(dialogs[0]).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // 3. Resign so both GameOverModal and GameSidebar game-over banner appear
    await user.click(screen.getByRole("button", { name: "Resign" }));
    await user.click(screen.getByRole("button", { name: /confirm\?/i }));

    const gameOverDialog = await screen.findByRole("dialog", {
      name: /bot won/i,
    });
    await user.click(
      within(gameOverDialog).getByRole("button", { name: "New Game" }),
    );

    await waitFor(() => {
      const openDialogs = screen.getAllByRole("dialog");
      expect(openDialogs).toHaveLength(1);
      expect(
        within(openDialogs[0]).getByRole("heading", { name: "New Game" }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // 4. GameSidebar game-over banner New Game button -> single dialog
    const sidebar = screen.getByRole("complementary", {
      name: "Game status and moves",
    });
    await user.click(within(sidebar).getByRole("button", { name: "New Game" }));

    await waitFor(() => {
      const openDialogs = screen.getAllByRole("dialog");
      expect(openDialogs).toHaveLength(1);
      expect(
        within(openDialogs[0]).getByRole("heading", { name: "New Game" }),
      ).toBeInTheDocument();
    });
  });

  it("opens compactly on standard games and auto-expands Starting Position on custom-FEN games", async () => {
    const user = userEvent.setup();
    renderStandaloneModal(false);

    // Open during standard game -> Starting Position collapsed
    await user.click(screen.getByRole("button", { name: "Open Modal" }));
    const dialog = screen.getByRole("dialog", { name: "New Game" });
    const positionToggle = within(dialog).getByRole("button", {
      name: /starting position/i,
    });
    expect(positionToggle).toHaveAttribute("aria-expanded", "false");

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Switch active game to a custom FEN -> Starting Position auto-expands
    await user.click(screen.getByRole("button", { name: "Load Custom Game" }));
    await user.click(screen.getByRole("button", { name: "Open Modal" }));

    const reopenedDialog = screen.getByRole("dialog", { name: "New Game" });
    const reopenedToggle = within(reopenedDialog).getByRole("button", {
      name: /starting position/i,
    });
    expect(reopenedToggle).toHaveAttribute("aria-expanded", "true");
    expect(within(reopenedDialog).getByLabelText("FEN String")).toHaveValue(
      CUSTOM_ENDGAME_FEN,
    );
  });

  it("starts a standard game immediately without calling POST /validate_fen", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    renderStandaloneModal(true);

    const dialog = screen.getByRole("dialog", { name: "New Game" });
    await user.click(within(dialog).getByRole("button", { name: "Black" }));
    await user.click(within(dialog).getByRole("button", { name: "Advanced" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Start Game" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("state-colour")).toHaveTextContent("Black");
    expect(screen.getByTestId("state-model")).toHaveTextContent("advanced");
    expect(screen.getByTestId("state-fen")).toHaveTextContent(startingPosition);
  });

  it("validates custom FEN via POST /validate_fen, displays errors on invalid FEN, and starts on valid preset", async () => {
    const user = userEvent.setup();
    const validatedFens: string[] = [];

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      if (String(input).endsWith("/validate_fen")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { fen: string };
        validatedFens.push(body.fen);
        const payload: ValidateFenResponse =
          body.fen === MATE_IN_2_PRESET.fen
            ? { valid: true, error: null }
            : { valid: false, error: "Invalid FEN: expected 8 ranks" };
        return jsonResponse(payload);
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderStandaloneModal(true);

    const dialog = screen.getByRole("dialog", { name: "New Game" });
    await user.click(
      within(dialog).getByRole("button", { name: /starting position/i }),
    );

    const fenInput = within(dialog).getByLabelText("FEN String");
    await user.type(fenInput, "not-a-valid-fen");
    await user.click(
      within(dialog).getByRole("button", { name: "Start Game" }),
    );

    expect(
      await within(dialog).findByText("Invalid FEN: expected 8 ranks"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "New Game" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("state-game-id")).toHaveTextContent("1");

    // Pick a valid preset and submit
    await user.click(
      within(dialog).getByRole("button", { name: MATE_IN_2_PRESET.label }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Start Game" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(validatedFens).toEqual(["not-a-valid-fen", MATE_IN_2_PRESET.fen]);
    expect(screen.getByTestId("state-fen")).toHaveTextContent(
      MATE_IN_2_PRESET.fen,
    );
    expect(screen.getByTestId("state-game-id")).toHaveTextContent("2");
  });
});
