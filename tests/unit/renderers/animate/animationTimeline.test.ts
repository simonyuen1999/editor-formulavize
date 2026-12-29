import { describe, expect, test } from "vitest";
import {
  TIMELINE_PENDING_CLASS,
  TIMELINE_PENDING_STYLESHEETS,
  computeTimelinePlan,
  isTimelinePending,
  type TimelineEdgeOrder,
  type TimelineNodeOrder,
} from "src/renderers/animate/animationTimeline";

// DAG insertion order for the default cubic recipe:
//   v_squared = multiply(v(), v())
//   v_cubed = multiply(v_squared, v())
//   output(v_cubed)
const nodes: TimelineNodeOrder[] = [
  { id: "multiply-0", order: [0] },
  { id: "v-0", order: [1] },
  { id: "v-1", order: [2] },
  { id: "multiply-1", order: [3] },
  { id: "v-2", order: [4] },
  { id: "output-0", order: [5] },
];

const edges: TimelineEdgeOrder[] = [
  { id: "v0->multiply0", sourceId: "v-0", targetId: "multiply-0" },
  { id: "v1->multiply0", sourceId: "v-1", targetId: "multiply-0" },
  {
    id: "multiply0->multiply1",
    sourceId: "multiply-0",
    targetId: "multiply-1",
  },
  { id: "v2->multiply1", sourceId: "v-2", targetId: "multiply-1" },
  { id: "multiply1->output", sourceId: "multiply-1", targetId: "output-0" },
];

const plan = computeTimelinePlan(nodes, edges);

function pendingIds(
  currentPlan: ReturnType<typeof computeTimelinePlan>,
  step: number,
): string[] {
  return [...currentPlan.revealStep.entries()]
    .filter(([, revealStep]) => isTimelinePending(step, revealStep))
    .map(([id]) => id);
}

describe("DAG-ordered animation timeline plan", () => {
  test("uses one step per node and one per edge", () => {
    expect(plan.totalSteps).toBe(11);
    expect(plan.totalSteps).toBe(nodes.length + edges.length);
    expect(plan.revealStep.size).toBe(11);
  });

  test("reveals nodes in DAG insertion order, not input order", () => {
    const reversed = computeTimelinePlan([...nodes].reverse(), edges);
    expect(reversed.revealStep.get("multiply-0")).toBe(1);
    expect(reversed.revealStep.get("v-0")).toBe(2);
    expect(reversed.revealStep.get("v-1")).toBe(4);
    expect(reversed.revealStep.get("multiply-1")).toBe(6);
    expect(reversed.revealStep.get("v-2")).toBe(8);
    expect(reversed.revealStep.get("output-0")).toBe(10);
  });

  test("gives each edge its own step after both endpoints exist", () => {
    expect(plan.revealStep.get("v0->multiply0")).toBe(3);
    expect(plan.revealStep.get("v1->multiply0")).toBe(5);
    expect(plan.revealStep.get("multiply0->multiply1")).toBe(7);
    expect(plan.revealStep.get("v2->multiply1")).toBe(9);
    expect(plan.revealStep.get("multiply1->output")).toBe(11);
  });

  test("keeps the full construction sequence from the DAG's insertion order", () => {
    expect(
      [...plan.revealStep.entries()]
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => id),
    ).toEqual([
      "multiply-0",
      "v-0",
      "v0->multiply0",
      "v-1",
      "v1->multiply0",
      "multiply-1",
      "multiply0->multiply1",
      "v-2",
      "v2->multiply1",
      "output-0",
      "multiply1->output",
    ]);
  });

  test("moves from all light-grey at step zero to everything restored at the end", () => {
    expect(pendingIds(plan, 0)).toHaveLength(11);
    expect(pendingIds(plan, 1)).toHaveLength(10);
    expect(pendingIds(plan, 1)).not.toContain("multiply-0");
    expect(pendingIds(plan, 2)).not.toContain("v-0");
    expect(pendingIds(plan, 3)).not.toContain("v0->multiply0");
    expect(pendingIds(plan, 10)).toEqual(["multiply1->output"]);
    expect(pendingIds(plan, plan.totalSteps)).toEqual([]);
  });

  test("sorts hierarchical DAG order paths lexicographically", () => {
    const nested = computeTimelinePlan(
      [
        { id: "root-late", order: [2] },
        { id: "child-node", order: [1, 0] },
        { id: "root-first", order: [0] },
        { id: "namespace", order: [1] },
      ],
      [],
    );
    const sequence = [...nested.revealStep.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);

    expect(sequence).toEqual([
      "root-first",
      "namespace",
      "child-node",
      "root-late",
    ]);
  });

  test("still counts an edge with an unknown endpoint as a final step", () => {
    const partial = computeTimelinePlan(
      [{ id: "a", order: [0] }],
      [{ id: "orphan-edge", sourceId: "missing", targetId: "a" }],
    );

    expect(partial.totalSteps).toBe(2);
    expect(partial.revealStep.get("orphan-edge")).toBe(2);
  });

  test("returns an empty plan for an empty graph", () => {
    const empty = computeTimelinePlan([], []);
    expect(empty.totalSteps).toBe(0);
    expect(empty.revealStep.size).toBe(0);
  });
});

describe("animation timeline pending edge style", () => {
  test("draws pending edges entirely in light grey at 10% opacity", () => {
    const edgeRule = TIMELINE_PENDING_STYLESHEETS.find((rule) =>
      rule.selector.startsWith("edge."),
    );
    expect(edgeRule?.selector).toContain(TIMELINE_PENDING_CLASS);
    const css = edgeRule?.css as Record<string, string>;

    for (const prefix of ["source", "mid-source", "target", "mid-target"]) {
      expect(css[`${prefix}-arrow-fill`]).toBe("filled");
      expect(css[`${prefix}-arrow-color`]).toBe("rgba(211,211,211,0.1)");
    }
    expect(css["line-color"]).toBe("rgba(211,211,211,0.1)");
  });
});
