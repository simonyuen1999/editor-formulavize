import { describe, test, expect } from "vitest";
import { ensureFizExtension, formatFileSize } from "src/files/fileSystemAccess";

describe("ensureFizExtension", () => {
  test("adds .fiz when the name has no extension", () => {
    expect(ensureFizExtension("recipe")).toBe("recipe.fiz");
  });

  test("keeps an existing .fiz extension", () => {
    expect(ensureFizExtension("recipe.fiz")).toBe("recipe.fiz");
  });

  test("is not fooled by the case of the extension", () => {
    expect(ensureFizExtension("recipe.FIZ")).toBe("recipe.FIZ");
  });

  test("replaces another extension with .fiz", () => {
    expect(ensureFizExtension("recipe.txt")).toBe("recipe.txt.fiz");
  });

  test("falls back to untitled for an empty name", () => {
    expect(ensureFizExtension("   ")).toBe("untitled.fiz");
  });
});

describe("formatFileSize", () => {
  test("shows the raw byte count with comma separators", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(999)).toBe("999 B");
    expect(formatFileSize(1000)).toBe("1,000 B");
    expect(formatFileSize(1536)).toBe("1,536 B");
    expect(formatFileSize(1234567)).toBe("1,234,567 B");
  });

  test("reports unknown for invalid sizes", () => {
    expect(formatFileSize(Number.NaN)).toBe("Unknown");
    expect(formatFileSize(-1)).toBe("Unknown");
  });
});
