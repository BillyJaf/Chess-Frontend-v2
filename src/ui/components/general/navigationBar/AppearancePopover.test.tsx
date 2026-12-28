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
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LegalMovesResponse } from "../../../../api/types";
import { GameSettingsProvider } from "../../../context/GameSettingsProvider";
import { GameVisualsProvider } from "../../../context/GameVisualsProvider";
import {
  UiPreferencesProvider,
  useUiPreferences,
  type UiPreferences,
} from "../../../context/UiPreferencesContext";
import { BOARD_THEMES_BY_ID } from "../../../themes/boardThemes";
import TileBoard from "../../game/board/TileBoard";
import AppearancePopover from "./AppearancePopover";
import NavigationBar from "./NavigationBar";

const INITIAL_LEGAL_MOVES_PAYLOAD: LegalMovesResponse = {
  game_over: null,
  legal_moves: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function resetDocumentAppearance() {
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.boardTheme;
  delete document.documentElement.dataset.animations;
  document.documentElement.style.removeProperty("--sq-light");
  document.documentElement.style.removeProperty("--sq-dark");
  document.documentElement.style.removeProperty("--coord-on-light");
  document.documentElement.style.removeProperty("--coord-on-dark");
}

const PreferencesInspector: React.FC = () => {
  const {
    themeMode,
    boardTheme,
    showCoordinates,
    showLegalMoves,
    animationsEnabled,
    soundEnabled,
  } = useUiPreferences();

  return (
    <div>
      <span data-testid="pref-theme">{themeMode}</span>
      <span data-testid="pref-board-theme">{boardTheme}</span>
      <span data-testid="pref-coordinates">{String(showCoordinates)}</span>
      <span data-testid="pref-legal-moves">{String(showLegalMoves)}</span>
      <span data-testid="pref-animations">{String(animationsEnabled)}</span>
      <span data-testid="pref-sound">{String(soundEnabled)}</span>
    </div>
  );
};

function renderPopover(initialPreferences?: Partial<UiPreferences>) {
  return render(
    <UiPreferencesProvider initialPreferences={initialPreferences}>
      <PreferencesInspector />
      <AppearancePopover />
    </UiPreferencesProvider>,
  );
}

describe("AppearancePopover", () => {
  afterEach(() => {
    cleanup();
    resetDocumentAppearance();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens and closes via trigger, close button, and Escape with accurate ARIA state", async () => {
    const user = userEvent.setup();
    renderPopover();

    const trigger = screen.getByRole("button", { name: "Appearance settings" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).not.toHaveAttribute("aria-expanded");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(
      screen.queryByRole("dialog", { name: "Appearance settings" }),
    ).not.toBeInTheDocument();

    // Open via trigger click
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Appearance settings" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute(
      "aria-controls",
      "appearance-preferences-popover",
    );

    // Close via X button
    await user.click(
      within(dialog).getByRole("button", {
        name: "Close appearance settings",
      }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Appearance settings" }),
      ).not.toBeInTheDocument();
    });
    expect(trigger).not.toHaveAttribute("aria-expanded");

    // Re-open and close via Escape
    await user.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Appearance settings" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Appearance settings" }),
      ).not.toBeInTheDocument();
    });
  });

  it("switches between Dark and Light mode and updates document data-theme without clearing selection", async () => {
    const user = userEvent.setup();
    renderPopover();

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByTestId("pref-theme")).toHaveTextContent("dark");

    await user.click(
      screen.getByRole("button", { name: "Appearance settings" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Appearance settings" });
    const darkButton = within(dialog).getByRole("button", { name: "Dark" });
    const lightButton = within(dialog).getByRole("button", { name: "Light" });

    expect(darkButton).toHaveAttribute("aria-pressed", "true");
    expect(lightButton).toHaveAttribute("aria-pressed", "false");

    // Switch to Light
    await user.click(lightButton);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(screen.getByTestId("pref-theme")).toHaveTextContent("light");
    expect(lightButton).toHaveAttribute("aria-pressed", "true");
    expect(darkButton).toHaveAttribute("aria-pressed", "false");

    // Re-clicking already-active Light must keep Light selected (exclusive ToggleButtonGroup guard)
    await user.click(lightButton);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(lightButton).toHaveAttribute("aria-pressed", "true");

    // Switch back to Dark
    await user.click(darkButton);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByTestId("pref-theme")).toHaveTextContent("dark");
    expect(darkButton).toHaveAttribute("aria-pressed", "true");
    expect(lightButton).toHaveAttribute("aria-pressed", "false");
  });

  it("updates document data-board-theme and CSS square tokens across all board palettes", async () => {
    const user = userEvent.setup();
    renderPopover();

    const root = document.documentElement;
    const assertPaletteApplied = (id: "walnut" | "slate" | "forest") => {
      const palette = BOARD_THEMES_BY_ID[id];
      expect(root.dataset.boardTheme).toBe(id);
      expect(root.style.getPropertyValue("--sq-light")).toBe(palette.light);
      expect(root.style.getPropertyValue("--sq-dark")).toBe(palette.dark);
      expect(root.style.getPropertyValue("--coord-on-light")).toBe(
        palette.coordOnLight,
      );
      expect(root.style.getPropertyValue("--coord-on-dark")).toBe(
        palette.coordOnDark,
      );
      expect(screen.getByTestId("pref-board-theme")).toHaveTextContent(id);
    };

    assertPaletteApplied("walnut");

    await user.click(
      screen.getByRole("button", { name: "Appearance settings" }),
    );
    const paletteGroup = screen.getByRole("group", { name: "Board palette" });
    const walnutBtn = within(paletteGroup).getByRole("button", {
      name: "Classic Walnut",
    });
    const slateBtn = within(paletteGroup).getByRole("button", {
      name: "Tournament Slate",
    });
    const forestBtn = within(paletteGroup).getByRole("button", {
      name: "Forest Linen",
    });

    expect(walnutBtn).toHaveAttribute("aria-pressed", "true");
    expect(slateBtn).toHaveAttribute("aria-pressed", "false");
    expect(forestBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(slateBtn);
    assertPaletteApplied("slate");
    expect(slateBtn).toHaveAttribute("aria-pressed", "true");
    expect(walnutBtn).toHaveAttribute("aria-pressed", "false");
    expect(forestBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(forestBtn);
    assertPaletteApplied("forest");
    expect(forestBtn).toHaveAttribute("aria-pressed", "true");
    expect(slateBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(walnutBtn);
    assertPaletteApplied("walnut");
    expect(walnutBtn).toHaveAttribute("aria-pressed", "true");
    expect(forestBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("toggles all preference switches and syncs animations attribute, board coordinates, and navbar sound state", async () => {
    const user = userEvent.setup();

    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/health_check")) {
        return jsonResponse({ status: "ok" });
      }
      if (url.endsWith("/legal_moves")) {
        return jsonResponse(INITIAL_LEGAL_MOVES_PAYLOAD);
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = render(
      <UiPreferencesProvider>
        <GameSettingsProvider>
          <PreferencesInspector />
          <NavigationBar />
          <GameVisualsProvider>
            <TileBoard />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </UiPreferencesProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Engine Ready" }),
      ).toBeInTheDocument();
    });

    // Defaults: all preferences on, coordinates rendered, animations="on", navbar unmuted
    expect(document.documentElement.dataset.animations).toBe("on");
    expect(
      container.querySelectorAll("span[aria-hidden='true']").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: "Mute move sounds" }),
    ).toHaveAttribute("data-sound-enabled", "true");

    await user.click(
      screen.getByRole("button", { name: "Appearance settings" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Appearance settings" });

    const coordinatesSwitch = within(dialog).getByRole("switch", {
      name: "Coordinates",
    });
    const legalMovesSwitch = within(dialog).getByRole("switch", {
      name: "Legal Move Hints",
    });
    const animationsSwitch = within(dialog).getByRole("switch", {
      name: "Piece Animations",
    });
    const soundSwitch = within(dialog).getByRole("switch", {
      name: "Move Sounds",
    });

    expect(coordinatesSwitch).toBeChecked();
    expect(legalMovesSwitch).toBeChecked();
    expect(animationsSwitch).toBeChecked();
    expect(soundSwitch).toBeChecked();

    // 1. Toggle Coordinates off -> hides rank/file labels on TileBoard
    await user.click(coordinatesSwitch);
    expect(coordinatesSwitch).not.toBeChecked();
    expect(screen.getByTestId("pref-coordinates")).toHaveTextContent("false");
    expect(within(container).queryByText("a")).not.toBeInTheDocument();
    expect(within(container).queryByText("8")).not.toBeInTheDocument();

    await user.click(coordinatesSwitch);
    expect(coordinatesSwitch).toBeChecked();
    expect(screen.getByTestId("pref-coordinates")).toHaveTextContent("true");
    expect(within(container).getByText("a")).toBeInTheDocument();
    expect(within(container).getByText("8")).toBeInTheDocument();

    // 2. Toggle Legal Move Hints off and back on
    await user.click(legalMovesSwitch);
    expect(legalMovesSwitch).not.toBeChecked();
    expect(screen.getByTestId("pref-legal-moves")).toHaveTextContent("false");

    await user.click(legalMovesSwitch);
    expect(legalMovesSwitch).toBeChecked();
    expect(screen.getByTestId("pref-legal-moves")).toHaveTextContent("true");

    // 3. Toggle Piece Animations off -> updates document.documentElement.dataset.animations
    await user.click(animationsSwitch);
    expect(animationsSwitch).not.toBeChecked();
    expect(screen.getByTestId("pref-animations")).toHaveTextContent("false");
    expect(document.documentElement.dataset.animations).toBe("off");

    await user.click(animationsSwitch);
    expect(animationsSwitch).toBeChecked();
    expect(document.documentElement.dataset.animations).toBe("on");

    // 4. Toggle Move Sounds off -> updates context and NavigationBar sound button
    await user.click(soundSwitch);
    expect(soundSwitch).not.toBeChecked();
    expect(screen.getByTestId("pref-sound")).toHaveTextContent("false");

    // Close popover to verify NavigationBar mute button reflects the toggled preference
    await user.click(
      within(dialog).getByRole("button", {
        name: "Close appearance settings",
      }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Appearance settings" }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "Unmute move sounds" }),
    ).toHaveAttribute("data-sound-enabled", "false");
  });
});
