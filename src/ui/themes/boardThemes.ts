export type BoardThemeId = "walnut" | "slate" | "forest";

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  light: string;
  dark: string;
  coordOnLight: string;
  coordOnDark: string;
}

export const DEFAULT_BOARD_THEME_ID: BoardThemeId = "walnut";

export const BOARD_THEMES: readonly BoardTheme[] = [
  {
    id: "walnut",
    name: "Classic Walnut",
    light: "#EADBC8",
    dark: "#A67B5B",
    coordOnLight: "#8C6244",
    coordOnDark: "#EADBC8",
  },
  {
    id: "slate",
    name: "Tournament Slate",
    light: "#DDE3EA",
    dark: "#70859C",
    coordOnLight: "#4E6278",
    coordOnDark: "#EDF2F7",
  },
  {
    id: "forest",
    name: "Forest Linen",
    light: "#E8EBD9",
    dark: "#6D8B68",
    coordOnLight: "#4B6647",
    coordOnDark: "#F2F4E6",
  },
] as const;

export const BOARD_THEMES_BY_ID: Readonly<Record<BoardThemeId, BoardTheme>> = {
  walnut: BOARD_THEMES[0],
  slate: BOARD_THEMES[1],
  forest: BOARD_THEMES[2],
};

export function isBoardThemeId(value: unknown): value is BoardThemeId {
  return value === "walnut" || value === "slate" || value === "forest";
}

export function getBoardTheme(id: BoardThemeId): BoardTheme {
  return BOARD_THEMES_BY_ID[id] ?? BOARD_THEMES_BY_ID[DEFAULT_BOARD_THEME_ID];
}
