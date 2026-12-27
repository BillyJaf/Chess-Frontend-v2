// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBeforeUnloadGuard } from "./useBeforeUnloadGuard";

function dispatchBeforeUnload() {
  const event = new Event("beforeunload", { cancelable: true });
  const preventDefaultSpy = vi.spyOn(event, "preventDefault");
  window.dispatchEvent(event);
  return { event, preventDefaultSpy };
}

describe("useBeforeUnloadGuard", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("does not attach a beforeunload listener when disabled", () => {
    const addSpy = vi.spyOn(window, "addEventListener");

    renderHook(() => useBeforeUnloadGuard(false));

    expect(addSpy.mock.calls.some(([type]) => type === "beforeunload")).toBe(
      false,
    );

    const { event, preventDefaultSpy } = dispatchBeforeUnload();
    expect(preventDefaultSpy).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("prevents beforeunload while enabled and detaches when disabled", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useBeforeUnloadGuard(enabled),
      { initialProps: { enabled: false } },
    );

    expect(dispatchBeforeUnload().event.defaultPrevented).toBe(false);

    rerender({ enabled: true });

    const active = dispatchBeforeUnload();
    expect(active.preventDefaultSpy).toHaveBeenCalledTimes(1);
    expect(active.event.defaultPrevented).toBe(true);

    rerender({ enabled: false });

    expect(removeSpy.mock.calls.some(([type]) => type === "beforeunload")).toBe(
      true,
    );
    const afterDisable = dispatchBeforeUnload();
    expect(afterDisable.preventDefaultSpy).not.toHaveBeenCalled();
    expect(afterDisable.event.defaultPrevented).toBe(false);
  });

  it("removes the beforeunload listener on unmount", () => {
    const { unmount } = renderHook(() => useBeforeUnloadGuard(true));

    expect(dispatchBeforeUnload().event.defaultPrevented).toBe(true);

    unmount();

    const afterUnmount = dispatchBeforeUnload();
    expect(afterUnmount.preventDefaultSpy).not.toHaveBeenCalled();
    expect(afterUnmount.event.defaultPrevented).toBe(false);
  });
});
