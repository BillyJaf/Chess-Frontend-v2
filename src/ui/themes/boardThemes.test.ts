import { describe, expect, it } from "vitest";
import {
  applyUiPreferencesToDocument,
  DEFAULT_UI_PREFERENCES,
} from "../context/UiPreferencesContext";
import {
  BOARD_THEMES,
  DEFAULT_BOARD_THEME_ID,
  getBoardTheme,
  isBoardThemeId,
} from "./boardThemes";
import { createAppTheme } from "./Theme";

describe("boardThemes and app theme factory", () => {
  it("defines Classic Walnut (default), Tournament Slate, and Forest Linen palettes", () => {
    expect(DEFAULT_BOARD_THEME_ID).toBe("walnut");
    expect(BOARD_THEMES.map((t) => t.id)).toEqual([
      "walnut",
      "slate",
      "forest",
    ]);

    const walnut = getBoardTheme("walnut");
    expect(walnut.name).toBe("Classic Walnut");
    expect(walnut.light).toBe("#EADBC8");
    expect(walnut.dark).toBe("#A67B5B");

    const slate = getBoardTheme("slate");
    expect(slate.name).toBe("Tournament Slate");
    expect(slate.light).toBe("#DDE3EA");
    expect(slate.dark).toBe("#70859C");

    const forest = getBoardTheme("forest");
    expect(forest.name).toBe("Forest Linen");
    expect(forest.light).toBe("#E8EBD9");
    expect(forest.dark).toBe("#6D8B68");
  });

  it("validates board theme IDs cleanly", () => {
    expect(isBoardThemeId("walnut")).toBe(true);
    expect(isBoardThemeId("slate")).toBe(true);
    expect(isBoardThemeId("forest")).toBe(true);
    expect(isBoardThemeId("ocean")).toBe(false);
    expect(isBoardThemeId(null)).toBe(false);
    expect(isBoardThemeId(123)).toBe(false);
  });

  it("creates dark and light MUI themes from createAppTheme", () => {
    const darkTheme = createAppTheme("dark");
    expect(darkTheme.palette.mode).toBe("dark");
    expect(darkTheme.palette.background.default).toBe("#111318");

    const lightTheme = createAppTheme("light");
    expect(lightTheme.palette.mode).toBe("light");
    expect(lightTheme.palette.background.default).toBe("#F4F1EA");
    expect(lightTheme.palette.text.primary).toBe("#1C1917");
  });

  it("applies theme mode, board palette tokens, and animations state to root element", () => {
    const styleProps = new Map<string, string>();
    const fakeRoot = {
      dataset: {} as DOMStringMap,
      style: {
        setProperty: (key: string, value: string) => {
          styleProps.set(key, value);
        },
      },
    } as unknown as HTMLElement;

    applyUiPreferencesToDocument(
      {
        themeMode: "light",
        boardTheme: "slate",
        animationsEnabled: false,
      },
      fakeRoot,
    );

    expect(fakeRoot.dataset.theme).toBe("light");
    expect(fakeRoot.dataset.boardTheme).toBe("slate");
    expect(fakeRoot.dataset.animations).toBe("off");
    expect(styleProps.get("--sq-light")).toBe("#DDE3EA");
    expect(styleProps.get("--sq-dark")).toBe("#70859C");
    expect(styleProps.get("--coord-on-light")).toBe("#4E6278");
    expect(styleProps.get("--coord-on-dark")).toBe("#EDF2F7");

    applyUiPreferencesToDocument(DEFAULT_UI_PREFERENCES, fakeRoot);
    expect(fakeRoot.dataset.theme).toBe("dark");
    expect(fakeRoot.dataset.boardTheme).toBe("walnut");
    expect(fakeRoot.dataset.animations).toBe("on");
    expect(styleProps.get("--sq-light")).toBe("#EADBC8");
    expect(styleProps.get("--sq-dark")).toBe("#A67B5B");
  });
});
