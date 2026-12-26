import { describe, expect, it } from "vitest";
import {
  isEditableEventTarget,
  resolveChessShortcut,
  type ShortcutKeyEventLike,
} from "./useChessShortcuts";

function makeKeyEvent(
  overrides: Partial<ShortcutKeyEventLike> & { key: string },
): ShortcutKeyEventLike {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    isComposing: false,
    target: null,
    ...overrides,
  };
}

describe("useChessShortcuts resolution and input/modal guards", () => {
  it("resolves all replay, gameplay, and dialog shortcuts", () => {
    expect(resolveChessShortcut(makeKeyEvent({ key: "ArrowLeft" }))).toBe(
      "replayPrev",
    );
    expect(resolveChessShortcut(makeKeyEvent({ key: "ArrowRight" }))).toBe(
      "replayNext",
    );
    expect(resolveChessShortcut(makeKeyEvent({ key: "Home" }))).toBe(
      "replayFirst",
    );
    expect(resolveChessShortcut(makeKeyEvent({ key: "End" }))).toBe(
      "replayLast",
    );
    expect(resolveChessShortcut(makeKeyEvent({ key: "f" }))).toBe("flip");
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "F", shiftKey: true })),
    ).toBe("flip");
    expect(resolveChessShortcut(makeKeyEvent({ key: "z" }))).toBe("undo");
    expect(resolveChessShortcut(makeKeyEvent({ key: "h" }))).toBe("hint");
    expect(resolveChessShortcut(makeKeyEvent({ key: "n" }))).toBe("newGame");
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "?", shiftKey: true })),
    ).toBe("shortcuts");
    expect(resolveChessShortcut(makeKeyEvent({ key: "Escape" }))).toBe(
      "escape",
    );
  });

  it("ignores non-Escape keypresses inside form inputs and editable elements", () => {
    const inputEl = { tagName: "INPUT" } as unknown as EventTarget;
    const textareaEl = { tagName: "TEXTAREA" } as unknown as EventTarget;
    const selectEl = { tagName: "SELECT" } as unknown as EventTarget;
    const editableEl = {
      tagName: "DIV",
      isContentEditable: true,
    } as unknown as EventTarget;
    const nestedInTextbox = {
      tagName: "SPAN",
      closest: (selector: string) =>
        selector.includes('[role="textbox"]') ? {} : null,
    } as unknown as EventTarget;
    const buttonEl = {
      tagName: "BUTTON",
      closest: () => null,
    } as unknown as EventTarget;

    expect(isEditableEventTarget(inputEl)).toBe(true);
    expect(isEditableEventTarget(textareaEl)).toBe(true);
    expect(isEditableEventTarget(selectEl)).toBe(true);
    expect(isEditableEventTarget(editableEl)).toBe(true);
    expect(isEditableEventTarget(nestedInTextbox)).toBe(true);
    expect(isEditableEventTarget(buttonEl)).toBe(false);

    // Typing FEN characters like 'n', 'f', 'h', 'z', '?', arrows inside textarea must be ignored
    for (const key of ["n", "f", "z", "h", "?", "ArrowLeft", "Home", "End"]) {
      expect(
        resolveChessShortcut(makeKeyEvent({ key, target: textareaEl })),
      ).toBeNull();
    }

    // Escape still passes through inside form inputs
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "Escape", target: textareaEl })),
    ).toBe("escape");

    // Focused button still allows shortcuts
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "f", target: buttonEl })),
    ).toBe("flip");
  });

  it("ignores non-Escape keypresses when a modal or menu is open", () => {
    for (const key of [
      "ArrowLeft",
      "ArrowRight",
      "Home",
      "End",
      "f",
      "z",
      "h",
      "n",
      "?",
    ]) {
      expect(
        resolveChessShortcut(makeKeyEvent({ key }), { modalOpen: true }),
      ).toBeNull();
    }

    expect(
      resolveChessShortcut(makeKeyEvent({ key: "Escape" }), {
        modalOpen: true,
      }),
    ).toBe("escape");
  });

  it("ignores browser modifier chords, IME composition, prevented events, and non-arrow repeats", () => {
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "z", ctrlKey: true })),
    ).toBeNull();
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "n", metaKey: true })),
    ).toBeNull();
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "ArrowLeft", altKey: true })),
    ).toBeNull();
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "f", defaultPrevented: true })),
    ).toBeNull();
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "f", isComposing: true })),
    ).toBeNull();

    // Holding ArrowLeft/ArrowRight repeats smoothly, while action keys do not repeat
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "ArrowLeft", repeat: true })),
    ).toBe("replayPrev");
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "ArrowRight", repeat: true })),
    ).toBe("replayNext");
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "f", repeat: true })),
    ).toBeNull();
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "z", repeat: true })),
    ).toBeNull();
    expect(
      resolveChessShortcut(makeKeyEvent({ key: "Home", repeat: true })),
    ).toBeNull();
  });
});
