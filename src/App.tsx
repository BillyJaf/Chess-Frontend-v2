import { useMemo, useState } from "react";
import { CssBaseline, ThemeProvider } from "@mui/material";
import Game from "./ui/components/game/Game";
import GeneralUI from "./ui/components/general/GeneralUI";
import { GameSettingsProvider } from "./ui/context/GameSettingsProvider";
import { GameVisualsProvider } from "./ui/context/GameVisualsProvider";
import {
  UiPreferencesProvider,
  useUiPreferences,
} from "./ui/context/UiPreferencesContext";
import { createAppTheme } from "./ui/themes/Theme";
import styles from "./App.module.css";

const ThemedApp: React.FC = () => {
  const { themeMode } = useUiPreferences();
  const theme = useMemo(() => createAppTheme(themeMode), [themeMode]);
  const [newGameModalOpen, setNewGameModalOpen] = useState<boolean>(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState<boolean>(false);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div className={styles.app}>
        <GameSettingsProvider>
          <GeneralUI
            newGameModalOpen={newGameModalOpen}
            setNewGameModalOpen={setNewGameModalOpen}
            shortcutsModalOpen={shortcutsModalOpen}
            setShortcutsModalOpen={setShortcutsModalOpen}
          />
          <GameVisualsProvider>
            <Game
              onOpenNewGame={() => setNewGameModalOpen(true)}
              onOpenShortcuts={() => setShortcutsModalOpen(true)}
            />
          </GameVisualsProvider>
        </GameSettingsProvider>
      </div>
    </ThemeProvider>
  );
};

function App() {
  return (
    <UiPreferencesProvider>
      <ThemedApp />
    </UiPreferencesProvider>
  );
}

export default App;
