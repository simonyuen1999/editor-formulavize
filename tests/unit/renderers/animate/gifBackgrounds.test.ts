import { describe, expect, test } from "vitest";
import {
  GIF_OVERLAY_CLASS,
  GIF_OVERLAY_STYLESHEETS,
  cssBackgroundFit,
  cssObjectFit,
  cssUrl,
  firstNumericStyleValue,
  firstStyleString,
  getSingleGifUrl,
  isGifImageValue,
} from "src/renderers/animate/gifBackgrounds";

describe("GIF background detection", () => {
  test("recognizes gif paths, query strings and data URLs", () => {
    expect(isGifImageValue("https://example.test/apple.gif")).toBe(true);
    expect(isGifImageValue("https://example.test/apple.GIF?v=2")).toBe(true);
    expect(isGifImageValue("https://example.test/apple.gif#frame")).toBe(true);
    expect(isGifImageValue("data:image/gif;base64,R0lGOD")).toBe(true);
    expect(isGifImageValue('url("https://example.test/apple.gif")')).toBe(true);
  });

  test("ignores images that are not GIFs", () => {
    expect(isGifImageValue("none")).toBe(false);
    expect(isGifImageValue("")).toBe(false);
    expect(isGifImageValue("https://example.test/apple.png")).toBe(false);
    expect(isGifImageValue("https://example.test/apple.svg")).toBe(false);
  });

  test("accepts the array and array-like shapes Cytoscape uses", () => {
    const url = "https://cmee4k.com/images/food/kiwi.gif";

    expect(getSingleGifUrl([url])).toBe(url);
    expect(getSingleGifUrl({ 0: url })).toBe(url);
    expect(getSingleGifUrl(`url("${url}")`)).toBe(url);
  });

  test("leaves none and multi-image backgrounds on the canvas", () => {
    expect(getSingleGifUrl(["none"])).toBeNull();
    expect(
      getSingleGifUrl([
        "https://example.test/apple.gif",
        "https://example.test/apple.png",
      ]),
    ).toBeNull();
    expect(
      getSingleGifUrl(["https://example.test/apple.gif", "none"]),
    ).toBeNull();
  });
});

describe("GIF overlay style translation", () => {
  test("maps Cytoscape background-fit values to CSS background-size", () => {
    expect(cssBackgroundFit("contain")).toBe("contain");
    expect(cssBackgroundFit("cover")).toBe("cover");
    expect(cssBackgroundFit("none")).toBe("auto");
    expect(cssBackgroundFit("anything-else")).toBe("auto");
  });

  test("maps Cytoscape background-fit to object-fit for the still frame", () => {
    expect(cssObjectFit("contain")).toBe("contain");
    expect(cssObjectFit("cover")).toBe("cover");
    expect(cssObjectFit("none")).toBe("none");
    expect(cssObjectFit("anything-else")).toBe("none");
  });

  test("reads the first value from Cytoscape's indexed values", () => {
    expect(firstStyleString(["contain"], "none")).toBe("contain");
    expect(firstStyleString({ 0: "no-repeat" }, "repeat")).toBe("no-repeat");
    expect(firstStyleString([], "repeat")).toBe("repeat");
    expect(firstNumericStyleValue([0.5], 1)).toBe(0.5);
    expect(firstNumericStyleValue({ 0: 0.25 }, 1)).toBe(0.25);
    expect(firstNumericStyleValue("bad", 1)).toBe(1);
  });

  test("escapes quotes when putting a URL into CSS", () => {
    expect(cssUrl('https://example.test/a"b.gif')).toBe(
      'url("https://example.test/a\\"b.gif")',
    );
  });

  test("the overlay class hides Cytoscape's static background image", () => {
    expect(GIF_OVERLAY_STYLESHEETS).toContainEqual({
      selector: `node.${GIF_OVERLAY_CLASS}`,
      css: { "background-image": "none" },
    });
  });
});
