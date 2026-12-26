import { describe, expect, it } from "vitest";
import { startingPosition } from "./constants";
import {
  findMatchingPreset,
  isStandardOrBlankFen,
  parseFenPlacement,
  POSITION_PRESETS,
  resolvePlayerColour,
} from "./presets";

describe("presets and local FEN preview helpers", () => {
  it("provides Standard, Queen Endgame, King & Pawn, and Mate in 2 presets with valid 8x8 placements and both kings", () => {
    expect(POSITION_PRESETS.map((p) => p.label)).toEqual([
      "Standard",
      "Queen Endgame",
      "King & Pawn",
      "Mate in 2",
    ]);

    for (const preset of POSITION_PRESETS) {
      const parsed = parseFenPlacement(preset.fen);
      expect(parsed.isValid).toBe(true);
      expect(parsed.squares).toHaveLength(64);
      expect(parsed.activeColor).toBe("White");
      expect(parsed.squares?.filter((s) => s === "K")).toHaveLength(1);
      expect(parsed.squares?.filter((s) => s === "k")).toHaveLength(1);
    }
  });

  it("identifies blank and standard FENs so /validate_fen can be skipped", () => {
    expect(isStandardOrBlankFen("")).toBe(true);
    expect(isStandardOrBlankFen("   \n\t ")).toBe(true);
    expect(isStandardOrBlankFen(startingPosition)).toBe(true);
    expect(isStandardOrBlankFen(`  ${startingPosition}  `)).toBe(true);

    for (const preset of POSITION_PRESETS.slice(1)) {
      expect(isStandardOrBlankFen(preset.fen)).toBe(false);
    }
    expect(isStandardOrBlankFen("invalid fen")).toBe(false);
  });

  it("matches presets cleanly and treats blank input as Standard", () => {
    expect(findMatchingPreset("")?.id).toBe("standard");
    expect(findMatchingPreset("   ")?.id).toBe("standard");
    expect(findMatchingPreset(startingPosition)?.id).toBe("standard");

    const mateIn2 = POSITION_PRESETS.find((p) => p.id === "mate-in-2");
    expect(mateIn2).toBeDefined();
    expect(findMatchingPreset(` ${mateIn2!.fen} `)?.id).toBe("mate-in-2");
    expect(findMatchingPreset("8/8/8/8/8/8/8/4K2k w - - 0 1")).toBeNull();
  });

  it("resolves White, Black, and Random colour choices", () => {
    expect(resolvePlayerColour("White")).toBe("White");
    expect(resolvePlayerColour("Black")).toBe("Black");
    expect(resolvePlayerColour("Random", () => 0.1)).toBe("White");
    expect(resolvePlayerColour("Random", () => 0.499)).toBe("White");
    expect(resolvePlayerColour("Random", () => 0.5)).toBe("Black");
    expect(resolvePlayerColour("Random", () => 0.99)).toBe("Black");
  });

  it("parses valid first-field FEN placements and defaults blank input to starting position", () => {
    const blank = parseFenPlacement("");
    expect(blank.isValid).toBe(true);
    expect(blank.activeColor).toBe("White");
    expect(blank.squares?.[0]).toBe("r"); // a8
    expect(blank.squares?.[63]).toBe("R"); // h1

    const placementOnly = parseFenPlacement("4k3/8/4K3/4P3/8/8/8/8");
    expect(placementOnly.isValid).toBe(true);
    expect(placementOnly.activeColor).toBeNull();
    expect(placementOnly.squares?.[4]).toBe("k"); // e8
    expect(placementOnly.squares?.[20]).toBe("K"); // e6
    expect(placementOnly.squares?.[28]).toBe("P"); // e5

    const blackToMove = parseFenPlacement("4k3/8/4K3/4P3/8/8/8/8 b - - 0 1");
    expect(blackToMove.isValid).toBe(true);
    expect(blackToMove.activeColor).toBe("Black");
  });

  it("rejects malformed FEN placements cleanly without throwing", () => {
    expect(parseFenPlacement("not-a-fen")).toEqual({
      squares: null,
      isValid: false,
      activeColor: null,
    });
    // Only 7 ranks
    expect(parseFenPlacement("8/8/8/8/8/8/8 w - - 0 1").isValid).toBe(false);
    // Rank sum > 8
    expect(parseFenPlacement("4k4/8/8/8/8/8/8/4K3 w - - 0 1").isValid).toBe(
      false,
    );
    // Rank sum < 8
    expect(parseFenPlacement("4k2/8/8/8/8/8/8/4K3 w - - 0 1").isValid).toBe(
      false,
    );
    // Unknown piece letter
    expect(parseFenPlacement("4k2Z/8/8/8/8/8/8/4K3 w - - 0 1").isValid).toBe(
      false,
    );
    // Zero digit is invalid in FEN
    expect(parseFenPlacement("0/8/8/8/8/8/8/4K3 w - - 0 1").isValid).toBe(
      false,
    );
  });
});
