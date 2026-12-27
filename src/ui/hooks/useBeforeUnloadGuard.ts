import { useEffect } from "react";

/**
 * Registers a `beforeunload` listener while `enabled` is true so the browser
 * displays its native leave-confirmation dialog before discarding an active game.
 * The listener is removed whenever `enabled` becomes false or on unmount.
 */
export function useBeforeUnloadGuard(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Required by legacy Chromium/Edge (< 119) to trigger the native dialog.
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [enabled]);
}
