import type { NodeSingular, StylesheetCSS } from "cytoscape";

/**
 * Nodes whose background is drawn by the DOM GIF overlay. The class hides the
 * image Cytoscape would otherwise paint once into the canvas, so the static
 * canvas frame cannot show through the animated overlay.
 */
export const GIF_OVERLAY_CLASS = "animate-gif-background";

interface PstyleValue {
  value?: unknown;
  strValue?: string;
}

/**
 * Cytoscape's public type definitions omit the runtime `pstyle` accessor, but
 * it is the only way to read the resolved image style the canvas will draw.
 */
export function nodePstyle(node: NodeSingular, property: string): PstyleValue {
  return (
    node as NodeSingular & {
      pstyle(name: string): PstyleValue;
    }
  ).pstyle(property);
}

export const GIF_OVERLAY_STYLESHEETS: StylesheetCSS[] = [
  {
    selector: `node.${GIF_OVERLAY_CLASS}`,
    css: { "background-image": "none" },
  },
];

/**
 * Cytoscape's indexed style values are arrays, but edge cases and serialized
 * values can present them as array-like objects. Normalize both to a list.
 */
function toList(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  if (typeof value === "object") {
    if ("length" in value) {
      return Array.from(value as ArrayLike<unknown>);
    }
    return Object.values(value as Record<string, unknown>);
  }
  return [value];
}

function unwrapCssUrl(value: string): string {
  return value
    .trim()
    .replace(/^url\(\s*/i, "")
    .replace(/\s*\)$/i, "")
    .replace(/^["']|["']$/g, "");
}

/** True for a URL whose image format is GIF, including data URLs. */
export function isGifImageValue(value: string): boolean {
  const normalized = value.trim();
  if (!normalized || normalized.toLowerCase() === "none") return false;
  const url = unwrapCssUrl(normalized);
  if (/^data:image\/gif(?:[;,]|$)/i.test(url)) return true;
  return /\.gif$/i.test(url.split(/[?#]/)[0]);
}

/**
 * The URL to put in the DOM overlay when every declared background image is
 * one GIF. Multi-image backgrounds stay on the canvas for now: suppressing and
 * reproducing the whole stack in CSS would be a larger, separate feature.
 */
export function getSingleGifUrl(value: unknown): string | null {
  const images = toList(value).filter(
    (entry): entry is string => typeof entry === "string",
  );
  if (images.length !== 1) return null;
  const raw = images[0];
  return isGifImageValue(raw) ? unwrapCssUrl(raw) : null;
}

export function firstStyleString(value: unknown, fallback: string): string {
  const first = toList(value)[0];
  return typeof first === "string" ? first : fallback;
}

export function firstNumericStyleValue(
  value: unknown,
  fallback: number,
): number {
  const first = toList(value)[0];
  return typeof first === "number" && Number.isFinite(first) ? first : fallback;
}

export function cssUrl(url: string): string {
  return `url("${url.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}")`;
}

export function cssBackgroundFit(fit: string): string {
  return fit === "contain" || fit === "cover" ? fit : "auto";
}

export function cssObjectFit(fit: string): string {
  return fit === "contain" || fit === "cover" ? fit : "none";
}
