// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { buildPrintDocument, printText } from "src/printing/printText";

afterEach(() => {
  document.querySelectorAll("iframe").forEach((frame) => frame.remove());
  vi.restoreAllMocks();
});

describe("buildPrintDocument", () => {
  test("includes the editor text and a printable title", () => {
    const document = buildPrintDocument("a -> b", "recipe.fiz");

    expect(document).toContain("<title>recipe.fiz</title>");
    expect(document).toContain("<pre>a -&gt; b</pre>");
  });

  test("escapes markup in the text and the title", () => {
    const document = buildPrintDocument('<b>hi</b> & "quoted"', "<recipe>.fiz");

    expect(document).toContain(
      "&lt;b&gt;hi&lt;/b&gt; &amp; &quot;quoted&quot;",
    );
    expect(document).toContain("&lt;recipe&gt;.fiz");
    expect(document).not.toContain("<b>hi</b>");
  });
});

describe("printText", () => {
  test("sends the text to an off-screen frame and opens the printer", () => {
    let afterPrint: (() => void) | undefined;
    const printWindow = {
      addEventListener: vi.fn((event: string, listener: () => void) => {
        if (event === "afterprint") afterPrint = listener;
      }),
      focus: vi.fn(),
      print: vi.fn(),
    };
    const printDocument = {
      open: vi.fn(),
      write: vi.fn(),
      close: vi.fn(),
    };
    vi.spyOn(
      HTMLIFrameElement.prototype,
      "contentWindow",
      "get",
    ).mockReturnValue(printWindow as unknown as Window);
    vi.spyOn(
      HTMLIFrameElement.prototype,
      "contentDocument",
      "get",
    ).mockReturnValue(printDocument as unknown as Document);

    printText("a -> b", "recipe.fiz");

    const iframe = document.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("aria-hidden")).toBe("true");
    expect(printDocument.open).toHaveBeenCalledTimes(1);
    expect(printDocument.write).toHaveBeenCalledWith(
      buildPrintDocument("a -> b", "recipe.fiz"),
    );
    expect(printDocument.close).toHaveBeenCalledTimes(1);
    expect(printWindow.print).toHaveBeenCalledTimes(1);

    afterPrint?.();
    expect(document.querySelector("iframe")).toBeNull();
  });
});
