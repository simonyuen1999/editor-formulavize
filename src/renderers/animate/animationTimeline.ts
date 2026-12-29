import type { StylesheetCSS } from "cytoscape";

export const TIMELINE_PENDING_CLASS = "animate-timeline-pending";

export interface TimelineNodeOrder {
  readonly id: string;
  /**
   * The DAG's insertion-order path, as attached to Cytoscape node data:
   * [root order] for a root node, [root order, local order] for a child.
   */
  readonly order: readonly number[];
}

export interface TimelineEdgeOrder {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
}

export interface TimelinePlan {
  /** One step per node and one per edge. */
  readonly totalSteps: number;
  /** 1-based step at which each node or edge is revealed. */
  readonly revealStep: ReadonlyMap<string, number>;
}

/**
 * Build the timeline from the order proposed by the DAG itself.
 *
 * Nodes reveal in DAG insertion order, which is the lexicographic order of the
 * order paths the renderer receives from makeCyElements. After each node, any
 * edge whose two endpoints have now both appeared reveals in DAG edge-list
 * order. An edge therefore has its own step immediately after the later of
 * its endpoint nodes. Edges with unknown endpoints are still counted and are
 * appended in edge-list order. Step 0 is the initial all-grey state.
 */
export function computeTimelinePlan(
  nodes: readonly TimelineNodeOrder[],
  edges: readonly TimelineEdgeOrder[],
): TimelinePlan {
  const sortedNodes = [...nodes].sort((a, b) => {
    for (let i = 0; i < Math.min(a.order.length, b.order.length); i += 1) {
      if (a.order[i] !== b.order[i]) return a.order[i] - b.order[i];
    }
    return a.order.length - b.order.length;
  });

  const revealStep = new Map<string, number>();
  let step = 0;
  const reveal = (id: string): void => {
    step += 1;
    revealStep.set(id, step);
  };

  for (const node of sortedNodes) {
    reveal(node.id);
    for (const edge of edges) {
      if (
        !revealStep.has(edge.id) &&
        revealStep.has(edge.sourceId) &&
        revealStep.has(edge.targetId)
      ) {
        reveal(edge.id);
      }
    }
  }

  // Defensive fallback: every edge is still an insertion and must get a step,
  // even if a malformed DAG refers to an endpoint that is not in the node list.
  for (const edge of edges) {
    if (!revealStep.has(edge.id)) reveal(edge.id);
  }

  return { totalSteps: step, revealStep };
}

/** True while an element should still be drawn in the pending light grey. */
export function isTimelinePending(
  step: number,
  revealStep: number | undefined,
): boolean {
  return revealStep !== undefined && step < revealStep;
}

/**
 * Appended after the recipe's own styles so an element carrying the pending
 * class ignores its declared colours. Removing the class restores them.
 */
export const TIMELINE_PENDING_STYLESHEETS: StylesheetCSS[] = [
  {
    selector: `node.${TIMELINE_PENDING_CLASS}`,
    css: {
      "background-color": "lightgrey",
      "background-fill": "solid",
      "background-image": "none",
      "border-color": "lightgrey",
      color: "#555555",
      "text-outline-color": "lightgrey",
      "text-background-color": "lightgrey",
      "overlay-color": "lightgrey",
      "underlay-color": "lightgrey",
    },
  },
  {
    selector: `edge.${TIMELINE_PENDING_CLASS}`,
    css: {
      // Before its step, the whole edge is light grey at 10% opacity: both the
      // connector stroke and the filled arrowhead. Removing the class at
      // reveal restores the recipe's colour, or the default light grey.
      "line-color": "rgba(211,211,211,0.1)",
      "line-fill": "solid",
      "target-arrow-fill": "filled",
      "source-arrow-fill": "filled",
      "mid-target-arrow-fill": "filled",
      "mid-source-arrow-fill": "filled",
      "target-arrow-color": "rgba(211,211,211,0.1)",
      "source-arrow-color": "rgba(211,211,211,0.1)",
      "mid-target-arrow-color": "rgba(211,211,211,0.1)",
      "mid-source-arrow-color": "rgba(211,211,211,0.1)",
      color: "#555555",
      "text-outline-color": "lightgrey",
      "text-background-color": "lightgrey",
      "overlay-color": "lightgrey",
      "underlay-color": "lightgrey",
    },
  },
];
