import {
  ExportFormat,
  RendererDescriptor,
} from "@formulavize/renderer-api-formulavize";
import { cytoscapeCompletions } from "./completions.js";
import { ANIMATE_RENDERER_NAME } from "./constants.js";

/**
 * The Animate renderer descriptor without the component that draws it.
 *
 * Kept apart from ./index so registry metadata can be read without importing
 * AnimateRenderer.vue, which pulls in cytoscape-svg and reaches for `window`
 * the moment it is loaded.
 */
export const animateRendererMeta: RendererDescriptor = {
  name: ANIMATE_RENDERER_NAME,
  displayName: "Animate Renderer",
  supportedExportFormats: [
    ExportFormat.PNG,
    ExportFormat.JPG,
    ExportFormat.SVG,
  ],
  completions: cytoscapeCompletions,
};
