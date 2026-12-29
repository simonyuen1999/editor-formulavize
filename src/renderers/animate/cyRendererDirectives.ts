import { Dag, StyleProperties } from "@formulavize/compiler-frontend-fiz/dag";
import { getRendererDirectiveProperties } from "@formulavize/renderer-api-formulavize";
import {
  ANIMATE_RENDERER_NAME,
  BACKGROUND_COLOR_PROPERTY,
} from "./constants.js";

/**
 * Resolved properties from this dag's '^animate' directive block.
 *
 * Directives describe things cytoscape has no stylesheet properties for, such
 * as the drawing surface and the layout, so they are consumed by the renderer
 * directly and never emitted as a selector.
 */
export function getCytoscapeDirectiveProperties(dag: Dag): StyleProperties {
  return getRendererDirectiveProperties(dag, ANIMATE_RENDERER_NAME);
}

export function getCanvasBackgroundColor(dag: Dag): string | undefined {
  return getCytoscapeDirectiveProperties(dag).get(BACKGROUND_COLOR_PROPERTY);
}
