import { useEffect, useRef } from "react";

export type ChessShortcutAction =
  | "replayPrev"
  | "replayNext"
  | "replayFirst"
  | "replayLast"
  | "flip"
  | "undo"
  | "hint"
  | "newGame"
  | "shortcuts"
  | "escape";

export interface ChessShortcutHandlers {
  onReplayPrev: () => void;
  onReplayNext: () => void;
  onReplayFirst: () => void;
  onReplayLast: () => void;
  onFlip: () => void;
  onUndo: () => void;
  onHint: () => void;
  onNewGame: () => void;
  onOpenShortcuts: () => void;
  onEscape?: () => void;
  enabled?: boolean;
}

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
  isComposing?: boolean;
  target: EventTarget | null;
}

export interface ResolveShortcutOptions {
  modalOpen?: boolean;
  activeElement?: Element | null;
}

const EDITABLE_SELECTOR = [
  "input",
  "textarea",
  "select",
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[contenteditable="plaintext-only"]',
  '[role="textbox"]',
  '[role="combobox"]',
  '[role="searchbox"]',
].join(", ");

const OPEN_MODAL_SELECTOR = [
  '[role="dialog"]:not([aria-hidden="true"])',
  '[role="alertdialog"]:not([aria-hidden="true"])',
  '[role="menu"]:not([aria-hidden="true"])',
  ".MuiModal-root:not(.MuiModal-hidden)",
].join(", ");

interface ElementLike {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }

  const el = target as ElementLike;
  const tagName =
    typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }

  if (el.isContentEditable === true) {
    return true;
  }

  if (typeof el.closest === "function") {
    try {
      return el.closest(EDITABLE_SELECTOR) !== null;
    } catch {
      return false;
    }
  }

  return false;
}

export function hasOpenModalOrMenu(
  root: ParentNode | null = typeof document !== "undefined" ? document : null,
): boolean {
  if (!root || typeof root.querySelector !== "function") {
    return false;
  }

  try {
    return root.querySelector(OPEN_MODAL_SELECTOR) !== null;
  } catch {
    return false;
  }
}

export function resolveChessShortcut(
  event: ShortcutKeyEventLike,
  options: ResolveShortcutOptions = {},
): ChessShortcutAction | null {
  if (event.defaultPrevented || event.isComposing) {
    return null;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  // Escape is never blocked by form inputs or open modals.
  if (event.key === "Escape") {
    return "escape";
  }

  if (
    isEditableEventTarget(event.target) ||
    isEditableEventTarget(options.activeElement ?? null)
  ) {
    return null;
  }

  if (options.modalOpen) {
    return null;
  }

  if (event.key === "ArrowLeft" && !event.shiftKey) {
    return "replayPrev";
  }

  if (event.key === "ArrowRight" && !event.shiftKey) {
    return "replayNext";
  }

  if (event.repeat) {
    return null;
  }

  if (event.key === "Home" && !event.shiftKey) {
    return "replayFirst";
  }

  if (event.key === "End" && !event.shiftKey) {
    return "replayLast";
  }

  if (event.key === "?") {
    return "shortcuts";
  }

  switch (event.key.toLowerCase()) {
    case "f":
      return "flip";
    case "z":
      return "undo";
    case "h":
      return "hint";
    case "n":
      return "newGame";
    default:
      return null;
  }
}

export function useChessShortcuts(handlers: ChessShortcutHandlers): void {
  const { enabled = true } = handlers;
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const modalOpen = hasOpenModalOrMenu(document);
      const action = resolveChessShortcut(event, {
        modalOpen,
        activeElement: document.activeElement,
      });

      if (!action) {
        return;
      }

      if (action === "escape") {
        // Leave open modals/menus free to handle Esc natively;
        // run board-level Esc cleanup only when no overlay is open.
        if (!modalOpen) {
          handlersRef.current.onEscape?.();
        }
        return;
      }

      event.preventDefault();

      switch (action) {
        case "replayPrev":
          handlersRef.current.onReplayPrev();
          break;
        case "replayNext":
          handlersRef.current.onReplayNext();
          break;
        case "replayFirst":
          handlersRef.current.onReplayFirst();
          break;
        case "replayLast":
          handlersRef.current.onReplayLast();
          break;
        case "flip":
          handlersRef.current.onFlip();
          break;
        case "undo":
          handlersRef.current.onUndo();
          break;
        case "hint":
          handlersRef.current.onHint();
          break;
        case "newGame":
          handlersRef.current.onNewGame();
          break;
        case "shortcuts":
          handlersRef.current.onOpenShortcuts();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled]);
}
