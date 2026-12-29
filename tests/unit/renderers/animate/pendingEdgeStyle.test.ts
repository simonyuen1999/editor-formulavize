import { describe, expect, test } from "vitest";
import cytoscape from "cytoscape";
import {
  TIMELINE_PENDING_CLASS,
  TIMELINE_PENDING_STYLESHEETS,
} from "src/renderers/animate/animationTimeline";
import { getBaseStylesheet } from "src/renderers/animate/cyStyleSheetsFactory";

function makeGraph() {
  const cy = cytoscape({
    headless: true,
    styleEnabled: true,
    elements: [
      { data: { id: "source" } },
      { data: { id: "target" } },
      { data: { id: "plain", source: "source", target: "target" } },
      { data: { id: "specified", source: "source", target: "target" } },
    ],
    style: [
      ...getBaseStylesheet(false),
      {
        selector: "edge[id = 'specified']",
        css: { "line-color": "#ff0000", "target-arrow-color": "#00ff00" },
      },
      ...TIMELINE_PENDING_STYLESHEETS,
    ],
  });
  cy.elements("edge").addClass(TIMELINE_PENDING_CLASS);
  return cy;
}

describe("pending edge appearance in Cytoscape", () => {
  test("draws the whole edge in light grey at 10% opacity before its step", () => {
    const cy = makeGraph();
    for (const id of ["plain", "specified"]) {
      const edge = cy.getElementById(id);
      expect(edge.style("target-arrow-fill")).toBe("filled");
      expect(edge.style("line-color")).toBe("rgba(211,211,211,0.1)");
      expect(edge.style("target-arrow-color")).toBe("rgba(211,211,211,0.1)");
    }
    cy.destroy();
  });

  test("reveals a recipe-coloured edge with a solid stroke in its own colours", () => {
    const cy = makeGraph();
    const edge = cy.getElementById("specified");
    edge.removeClass(TIMELINE_PENDING_CLASS);

    expect(edge.style("target-arrow-fill")).toBe("filled");
    expect(edge.style("line-fill")).toBe("solid");
    expect(edge.style("line-color")).toBe("rgb(255,0,0)");
    expect(edge.style("target-arrow-color")).toBe("rgb(0,255,0)");
    cy.destroy();
  });

  test("reveals an uncoloured edge with a solid light-grey stroke and fill", () => {
    const cy = makeGraph();
    const edge = cy.getElementById("plain");
    edge.removeClass(TIMELINE_PENDING_CLASS);

    expect(edge.style("target-arrow-fill")).toBe("filled");
    expect(edge.style("line-fill")).toBe("solid");
    expect(edge.style("line-color")).toBe("rgb(211,211,211)");
    expect(edge.style("target-arrow-color")).toBe("rgb(211,211,211)");
    cy.destroy();
  });
});
