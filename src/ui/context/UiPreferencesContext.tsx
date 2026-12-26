import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_BOARD_THEME_ID,
  getBoardTheme,
  type BoardThemeId,
} from "../themes/boardThemes";
import type { AppThemeMode } from "../themes/Theme";

export interface UiPreferences {
  themeMode: AppThemeMode;
  boardTheme: BoardThemeId;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationsEnabled: boolean;
  soundEnabled: boolean;
}

export interface UiPreferencesContextValue extends UiPreferences {
  setThemeMode: (mode: AppThemeMode) => void;
  toggleThemeMode: () => void;
  setBoardTheme: (theme: BoardThemeId) => void;
  setShowCoordinates: (show: boolean) => void;
  setShowLegalMoves: (show: boolean) => void;
  setAnimationsEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  themeMode: "dark",
  boardTheme: DEFAULT_BOARD_THEME_ID,
  showCoordinates: true,
  showLegalMoves: true,
  animationsEnabled: true,
  soundEnabled: true,
};

// eslint-disable-next-line react-refresh/only-export-components
export function applyUiPreferencesToDocument(
  preferences: Pick<
    UiPreferences,
    "themeMode" | "boardTheme" | "animationsEnabled"
  >,
  root: HTMLElement | null = typeof document !== "undefined"
    ? document.documentElement
    : null,
): void {
  if (!root) {
    return;
  }

  const palette = getBoardTheme(preferences.boardTheme);
  root.dataset.theme = preferences.themeMode;
  root.dataset.boardTheme = palette.id;
  root.dataset.animations = preferences.animationsEnabled ? "on" : "off";

  root.style.setProperty("--sq-light", palette.light);
  root.style.setProperty("--sq-dark", palette.dark);
  root.style.setProperty("--coord-on-light", palette.coordOnLight);
  root.style.setProperty("--coord-on-dark", palette.coordOnDark);
}

const UiPreferencesContext = createContext<
  UiPreferencesContextValue | undefined
>(undefined);

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface UiPreferencesProviderProps {
  initialPreferences?: Partial<UiPreferences>;
  children: React.ReactNode;
}

export const UiPreferencesProvider: React.FC<UiPreferencesProviderProps> = ({
  initialPreferences,
  children,
}) => {
  const [preferences, setPreferences] = useState<UiPreferences>(() => ({
    ...DEFAULT_UI_PREFERENCES,
    ...initialPreferences,
  }));

  useIsomorphicLayoutEffect(() => {
    applyUiPreferencesToDocument(preferences);
  }, [
    preferences.themeMode,
    preferences.boardTheme,
    preferences.animationsEnabled,
  ]);

  const setThemeMode = useCallback((themeMode: AppThemeMode) => {
    setPreferences((prev) =>
      prev.themeMode === themeMode ? prev : { ...prev, themeMode },
    );
  }, []);

  const toggleThemeMode = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      themeMode: prev.themeMode === "dark" ? "light" : "dark",
    }));
  }, []);

  const setBoardTheme = useCallback((boardTheme: BoardThemeId) => {
    setPreferences((prev) =>
      prev.boardTheme === boardTheme ? prev : { ...prev, boardTheme },
    );
  }, []);

  const setShowCoordinates = useCallback((showCoordinates: boolean) => {
    setPreferences((prev) =>
      prev.showCoordinates === showCoordinates
        ? prev
        : { ...prev, showCoordinates },
    );
  }, []);

  const setShowLegalMoves = useCallback((showLegalMoves: boolean) => {
    setPreferences((prev) =>
      prev.showLegalMoves === showLegalMoves
        ? prev
        : { ...prev, showLegalMoves },
    );
  }, []);

  const setAnimationsEnabled = useCallback((animationsEnabled: boolean) => {
    setPreferences((prev) =>
      prev.animationsEnabled === animationsEnabled
        ? prev
        : { ...prev, animationsEnabled },
    );
  }, []);

  const setSoundEnabled = useCallback((soundEnabled: boolean) => {
    setPreferences((prev) =>
      prev.soundEnabled === soundEnabled ? prev : { ...prev, soundEnabled },
    );
  }, []);

  const toggleSound = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      soundEnabled: !prev.soundEnabled,
    }));
  }, []);

  const value = useMemo<UiPreferencesContextValue>(
    () => ({
      ...preferences,
      setThemeMode,
      toggleThemeMode,
      setBoardTheme,
      setShowCoordinates,
      setShowLegalMoves,
      setAnimationsEnabled,
      setSoundEnabled,
      toggleSound,
    }),
    [
      preferences,
      setThemeMode,
      toggleThemeMode,
      setBoardTheme,
      setShowCoordinates,
      setShowLegalMoves,
      setAnimationsEnabled,
      setSoundEnabled,
      toggleSound,
    ],
  );

  return (
    <UiPreferencesContext.Provider value={value}>
      {children}
    </UiPreferencesContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useUiPreferences(): UiPreferencesContextValue {
  const context = useContext(UiPreferencesContext);
  if (!context) {
    throw new Error(
      "useUiPreferences must be used within a UiPreferencesProvider.",
    );
  }
  return context;
}
