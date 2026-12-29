import { RendererPlugin } from "@formulavize/renderer-api-formulavize";
import AnimateRenderer from "./AnimateRenderer.vue";
import { animateRendererMeta } from "./meta.js";

/**
 * The in-repo Animate renderer, as the editor consumes it. It uses the local
 * Cytoscape engine and layers the timeline on top.
 *
 * Browser-side only: the standalone package's node-side headless entry point
 * was deliberately not migrated, so jsdom and the canvas backend never reach
 * this browser host.
 */
export const animatePlugin: RendererPlugin = {
  ...animateRendererMeta,
  component: AnimateRenderer,
};
