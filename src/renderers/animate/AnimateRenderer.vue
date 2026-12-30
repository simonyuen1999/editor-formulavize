<template>
  <div class="cytoscape-wrapper">
    <div ref="container" class="cytoscape-renderer">
      <!-- GIFs are DOM images because a canvas cannot animate them itself. -->
      <div ref="gifOverlay" class="gif-overlay" aria-hidden="true" />
    </div>
    <div ref="popperContainer" class="popper-overlay" />
    <div class="timeline-control">
      <button
        type="button"
        class="timeline-button"
        aria-label="Start timeline animation"
        title="Start animation"
        @click="startTimelineAnimation"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5v14l11-7z" />
        </svg>
      </button>
      <input
        :value="timelineStep"
        class="timeline-slider"
        type="range"
        min="0"
        :max="timelineTotalSteps"
        step="1"
        aria-label="Graph reveal timeline"
        :aria-valuetext="`Step ${timelineStep} of ${timelineTotalSteps}`"
        @input="onTimelineInput"
      />
      <button
        type="button"
        class="timeline-button"
        aria-label="Reset timeline to top"
        title="Reset to top"
        @click="resetTimelineAnimation"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"
          />
        </svg>
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, PropType } from "vue";
import cytoscape, {
  Core,
  ElementsDefinition,
  Layouts,
  NodeSingular,
  StylesheetCSS,
} from "cytoscape";
import cytoscapePopper, {
  PopperFactory,
  PopperInstance,
  PopperOptions,
} from "cytoscape-popper";
import {
  computePosition,
  ReferenceElement,
  FloatingElement,
} from "@floating-ui/dom";
// @ts-expect-error: missing types
import svg from "cytoscape-svg";
import { makeCyElements } from "./cyGraphFactory.js";
import { makeCyStylesheets } from "./cyStyleSheetsFactory.js";
import { getCanvasBackgroundColor } from "./cyRendererDirectives.js";
import {
  makeLayoutOptions,
  getLayoutSignature,
  getDagLayoutProvider,
} from "./cyLayout.js";
import { ensureLayoutRegistered } from "./cyLayoutExtensions.js";
import { captureNodePositions, applyNodePositions } from "./cyNodePositions.js";
import { exportCyToBlob } from "./cyExport.js";
import {
  setupCyPoppers,
  addDescriptionGhostNodes,
  PopperCleanup,
} from "./cyPopperExtender.js";
import { diffCyElements, applyDataUpdates } from "./cyDiffer.js";
import { Dag } from "@formulavize/compiler-frontend-fiz/dag";
import {
  TIMELINE_PENDING_CLASS,
  TIMELINE_PENDING_STYLESHEETS,
  computeTimelinePlan,
  isTimelinePending,
} from "./animationTimeline.js";
import {
  GIF_OVERLAY_CLASS,
  GIF_OVERLAY_STYLESHEETS,
  cssBackgroundFit,
  cssObjectFit,
  cssUrl,
  firstNumericStyleValue,
  firstStyleString,
  getSingleGifUrl,
  nodePstyle,
} from "./gifBackgrounds.js";
// file-saver is CommonJS, so it is imported by default and destructured:
// a named import survives a bundler but not Node's ESM loader, which
// this package's published build has to go through.
import FileSaver from "file-saver";
const { saveAs } = FileSaver;
import { FileExportOptions } from "@formulavize/renderer-api-formulavize";

declare module "cytoscape-popper" {
  // PopperOptions extends ComputePositionConfig from @floating-ui/dom
  interface PopperInstance {
    update(): void;
  }
}

const popperFactory: PopperFactory = (
  ref: ReferenceElement,
  content: FloatingElement,
  opts?: PopperOptions,
): PopperInstance => {
  const popperOptions = {
    // see https://floating-ui.com/docs/computePosition#options
    ...opts,
  };

  function update() {
    computePosition(ref, content, popperOptions).then(({ x, y }) => {
      Object.assign(content.style, {
        left: `${x}px`,
        top: `${y}px`,
      });
    });
  }
  update();
  return { update };
};

// The Cytoscape renderer may already have registered these extensions on the
// shared Cytoscape module. Check first so loading both renderers does not
// produce duplicate-registration warnings.
function ensureRendererExtensions(): void {
  if (cytoscape("core", "popper") === undefined) {
    cytoscape.use(cytoscapePopper(popperFactory));
  }
  if (cytoscape("core", "svg") === undefined) {
    cytoscape.use(svg);
  }
}

/** Wash-out treatment for the static first frame of a not-yet-revealed node. */
const PENDING_GIF_FILTER = "grayscale(1) brightness(1.2) opacity(0.45)";

interface GifOverlayEntry {
  node: NodeSingular;
  element: HTMLDivElement;
  /** Holds the GIF's first frame while the node is still pending. */
  still: HTMLCanvasElement;
  /** The CSS background that animates once the node is revealed. */
  animatedBackground: string;
  showingAnimation: boolean;
}

/**
 * AnimateRenderer - The initial animate renderer uses Cytoscape.js for DAG
 * visualization; animation will be layered on here later.
 */
const AnimateRenderer = defineComponent({
  name: "AnimateRenderer",
  props: {
    dag: {
      type: Object as PropType<Dag>,
      required: true,
    },
    isDark: {
      type: Boolean,
      default: false,
    },
  },
  data() {
    return {
      cy: null as Core | null,
      previousElements: null as ElementsDefinition | null,
      previousStylesheetsJson: null as string | null,
      previousLayoutSignature: null as string | null,
      runningLayout: null as Layouts | null,
      popperCleanup: null as PopperCleanup | null,
      timelineStep: 0,
      timelineTotalSteps: 1,
      animationTimer: null as number | null,
      gifOverlayEntries: markRaw(new Map<string, GifOverlayEntry>()) as Map<
        string,
        GifOverlayEntry
      >,
    };
  },
  watch: {
    dag() {
      this.updateDag(this.dag);
    },
    isDark() {
      this.applyThemeStyles();
    },
    timelineStep() {
      this.applyTimelineState();
    },
  },
  mounted(): void {
    this.initializeCytoscape();
  },
  beforeUnmount(): void {
    this.stopTimelineAnimation();
    this.clearGifOverlays();
    if (this.cy) {
      this.cy.destroy();
      // A layout awaiting its extension checks this before touching the core.
      this.cy = null;
    }
  },
  methods: {
    initializeCytoscape(): void {
      // Layout extensions register lazily in runLayout so the large elk bundle
      // is only fetched by recipes that ask for it.
      ensureRendererExtensions();
      const cy = cytoscape({
        container: this.$refs.container as HTMLElement,
      });
      this.cy = cy;
      // The GIF overlay is DOM, so it has to follow Cytoscape's own geometry
      // whenever the canvas repaints (pan, zoom, drag, layout, reveal).
      cy.on("render", this.syncGifOverlayGeometry);
      this.applyGrabbability();
      this.updateDag(this.dag);
    },

    // A layout that places nothing needs its nodes draggable; otherwise the
    // user could never manually arrange them.
    applyGrabbability(): void {
      if (!this.cy) return;
      const { nodesAlwaysGrabbable } = getDagLayoutProvider(this.dag);
      this.cy.autoungrabify(!nodesAlwaysGrabbable);
    },

    // Layout is an expensive operation regardless of a change's size.
    async runLayout(): Promise<void> {
      const layoutOptions = makeLayoutOptions(this.dag);
      try {
        // Awaiting registration also keeps layout off the synchronous update
        // path. elk is only downloaded when a recipe asks for it.
        await ensureLayoutRegistered(cytoscape, layoutOptions.name);
      } catch (error) {
        console.error(`Failed to load the ${layoutOptions.name} layout`, error);
        return;
      }
      // The component may have unmounted while the extension was downloading.
      if (!this.cy) return;
      // elk positions nodes asynchronously, so a superseded run has to
      // be stopped or it would overwrite the newer layout's positions.
      this.runningLayout?.stop();
      this.runningLayout = this.cy.layout(layoutOptions);
      this.runningLayout.run();
    },

    makeStylesheets(): StylesheetCSS[] {
      return [
        ...makeCyStylesheets(this.dag, this.isDark),
        ...TIMELINE_PENDING_STYLESHEETS,
        ...GIF_OVERLAY_STYLESHEETS,
      ];
    },

    applyStyles(newStylesheets: StylesheetCSS[]): void {
      if (!this.cy) return;
      const stylesheetsJson = JSON.stringify(newStylesheets);
      if (stylesheetsJson !== this.previousStylesheetsJson) {
        this.cy.style(newStylesheets).update();
        this.cy.forceRender();
        this.previousStylesheetsJson = stylesheetsJson;
      }
    },

    // Paint the container with the '^animate' background so the editor shows
    // what an export will contain. Clearing the inline style hands the
    // background back to the themed --fviz-bg rule.
    applyCanvasBackground(): void {
      const container = this.$refs.container as HTMLElement | undefined;
      if (!container) return;
      container.style.backgroundColor =
        getCanvasBackgroundColor(this.dag) ?? "";
    },

    applyThemeStyles(): void {
      if (!this.cy) return;
      const newStylesheets = this.makeStylesheets();
      this.applyStyles(newStylesheets);
      this.applyCanvasBackground();
      this.refreshGifOverlays();
    },

    /**
     * Advance one layer phase per second. A run that starts at the bottom is a
     * replay from the top; starting part-way through continues from that step.
     */
    startTimelineAnimation(): void {
      this.stopTimelineAnimation();
      if (this.timelineStep >= this.timelineTotalSteps) this.timelineStep = 0;
      this.animationTimer = window.setInterval(() => {
        if (!this.cy || this.timelineStep >= this.timelineTotalSteps) {
          this.stopTimelineAnimation();
          return;
        }
        this.timelineStep += 1;
        if (this.timelineStep >= this.timelineTotalSteps) {
          this.stopTimelineAnimation();
        }
      }, 1000);
    },

    stopTimelineAnimation(): void {
      if (this.animationTimer !== null) {
        window.clearInterval(this.animationTimer);
        this.animationTimer = null;
      }
    },

    resetTimelineAnimation(): void {
      this.stopTimelineAnimation();
      this.timelineStep = 0;
    },

    onTimelineInput(event: Event): void {
      // A manual drag or keyboard change takes ownership from the timer.
      this.stopTimelineAnimation();
      const value = Number((event.target as HTMLInputElement).value);
      if (Number.isFinite(value)) this.timelineStep = value;
    },

    /**
     * Mark every node and edge that the timeline has not reached yet. The
     * order is the DAG's own insertion order, not the rendered layout: nodes
     * use the order path attached by makeCyElements, and each edge reveals
     * after both endpoint nodes have appeared in DAG edge-list order.
     */
    applyTimelineState(): void {
      const cy = this.cy;
      if (!cy) return;

      const nodes = cy.nodes().toArray();
      const edges = cy.edges().toArray();
      const plan = computeTimelinePlan(
        nodes.map((node, index) => {
          const order = node.data("order") as unknown;
          return {
            id: node.id(),
            order: Array.isArray(order) ? order.map(Number) : [index],
          };
        }),
        edges.map((edge) => ({
          id: edge.id(),
          sourceId: edge.source().id(),
          targetId: edge.target().id(),
        })),
      );
      this.timelineTotalSteps = Math.max(1, plan.totalSteps);
      if (this.timelineStep > plan.totalSteps) {
        this.timelineStep = plan.totalSteps;
      }
      const step = this.timelineStep;

      cy.batch(() => {
        for (const node of nodes) {
          node.toggleClass(
            TIMELINE_PENDING_CLASS,
            isTimelinePending(step, plan.revealStep.get(node.id())),
          );
        }
        for (const edge of edges) {
          edge.toggleClass(
            TIMELINE_PENDING_CLASS,
            isTimelinePending(step, plan.revealStep.get(edge.id())),
          );
        }
      });
      this.syncGifOverlayGeometry();
    },

    /**
     * Finds recipe backgrounds that are a single GIF and moves their display
     * into a DOM layer over the canvas. The canvas draw of that image is
     * suppressed so its frozen first frame cannot show through the animated
     * one. Pending styles also hide images, so resolve the recipe's image
     * first and restore the timeline's pending classes afterwards.
     */
    refreshGifOverlays(): void {
      const cy = this.cy;
      if (!cy) return;

      const layer = this.$refs.gifOverlay as HTMLElement | undefined;
      this.clearGifOverlays();
      cy.nodes().removeClass(GIF_OVERLAY_CLASS);
      if (!layer) {
        this.applyTimelineState();
        return;
      }

      cy.nodes().removeClass(TIMELINE_PENDING_CLASS);
      for (const node of cy.nodes()) {
        const url = getSingleGifUrl(nodePstyle(node, "background-image").value);
        if (!url) continue;
        node.addClass(GIF_OVERLAY_CLASS);
        const overlay = this.createGifOverlayElement(node, url);
        layer.appendChild(overlay.element);
        this.gifOverlayEntries.set(node.id(), { node, ...overlay });
      }

      this.applyTimelineState();
    },

    createGifOverlayElement(
      node: NodeSingular,
      url: string,
    ): {
      element: HTMLDivElement;
      still: HTMLCanvasElement;
      animatedBackground: string;
      showingAnimation: boolean;
    } {
      const element = document.createElement("div");
      element.className = "gif-node-overlay";
      element.dataset.nodeId = node.id();

      const fit = firstStyleString(
        nodePstyle(node, "background-fit").value,
        "none",
      );
      const position = [
        nodePstyle(node, "background-position-x").strValue || "50%",
        nodePstyle(node, "background-position-y").strValue || "50%",
      ].join(" ");

      const style = element.style;
      style.position = "absolute";
      style.top = "0";
      style.left = "0";
      style.display = "none";
      style.overflow = "hidden";
      style.pointerEvents = "none";
      style.userSelect = "none";
      style.backgroundRepeat = firstStyleString(
        nodePstyle(node, "background-repeat").value,
        "no-repeat",
      );
      style.backgroundSize = cssBackgroundFit(fit);
      style.backgroundPosition = position;
      // Start on the static first frame. syncGifOverlayGeometry switches to
      // the animated background when the timeline reveals this node.
      style.backgroundImage = "none";

      const still = document.createElement("canvas");
      still.className = "gif-node-overlay-still";
      still.style.position = "absolute";
      still.style.inset = "0";
      still.style.width = "100%";
      still.style.height = "100%";
      still.style.objectFit = cssObjectFit(fit);
      still.style.objectPosition = position;
      still.style.pointerEvents = "none";
      still.style.filter = PENDING_GIF_FILTER;
      still.style.display = "block";
      element.appendChild(still);
      this.renderGifFirstFrame(still, url);

      return {
        element,
        still,
        animatedBackground: cssUrl(url),
        showingAnimation: false,
      };
    },

    /**
     * A 2D canvas always draws the first/default frame of an animated image,
     * independent of GIF playback. That makes a one-off draw a cheap still
     * frame even when the image host does not allow CORS reads.
     */
    renderGifFirstFrame(still: HTMLCanvasElement, url: string): void {
      const image = new Image();
      image.addEventListener("load", () => {
        if (!still.isConnected) return;
        if (!image.naturalWidth || !image.naturalHeight) return;
        still.width = image.naturalWidth;
        still.height = image.naturalHeight;
        still.getContext("2d")?.drawImage(image, 0, 0);
      });
      image.src = url;
    },

    syncGifOverlayGeometry(): void {
      for (const entry of this.gifOverlayEntries.values()) {
        const { node, element, still } = entry;
        if (node.removed() || !node.visible()) {
          element.style.display = "none";
          continue;
        }

        const width = Number.parseFloat(node.renderedStyle("width"));
        const height = Number.parseFloat(node.renderedStyle("height"));
        if (!Number.isFinite(width) || !Number.isFinite(height)) {
          element.style.display = "none";
          continue;
        }

        const showAnimation = !node.hasClass(TIMELINE_PENDING_CLASS);
        if (entry.showingAnimation !== showAnimation) {
          entry.showingAnimation = showAnimation;
          element.style.backgroundImage = showAnimation
            ? entry.animatedBackground
            : "none";
          still.style.display = showAnimation ? "none" : "block";
        }

        const position = node.renderedPosition();
        element.style.display = "block";
        element.style.width = `${width}px`;
        element.style.height = `${height}px`;
        element.style.transform = `translate(${position.x - width / 2}px, ${
          position.y - height / 2
        }px)`;
        element.style.opacity = String(
          firstNumericStyleValue(nodePstyle(node, "opacity").value, 1) *
            firstNumericStyleValue(
              nodePstyle(node, "background-image-opacity").value,
              1,
            ),
        );
      }
    },

    clearGifOverlays(): void {
      for (const { element } of this.gifOverlayEntries.values()) {
        element.remove();
      }
      this.gifOverlayEntries.clear();
    },

    setGifCanvasBackgroundsSuppressed(suppressed: boolean): void {
      for (const { node } of this.gifOverlayEntries.values()) {
        node.toggleClass(GIF_OVERLAY_CLASS, suppressed);
      }
    },

    updateDag(dag: Dag): void {
      if (!this.cy) return;

      const newElements = makeCyElements(dag);
      const newStylesheets = this.makeStylesheets();

      this.applyGrabbability();

      if (!this.previousElements) {
        // First render: full build
        this.cy.add(newElements);
        this.applyStyles(newStylesheets);
        this.popperCleanup?.();
        this.popperCleanup = setupCyPoppers(
          this.cy,
          dag,
          this.$refs.popperContainer as HTMLElement,
        );
        this.previousLayoutSignature = getLayoutSignature(dag);
        this.runLayout();
      } else {
        const diff = diffCyElements(this.previousElements, newElements);

        if (diff.topologyChanged) {
          // Layouts that preserve positions (such as manual mode) store node
          // coordinates only in the Cytoscape graph instance, not in the DAG model.
          // Capture current node positions by element ID so they survive the graph
          // element rebuild below and are retained during the layout run.
          const manualPositions = getDagLayoutProvider(dag).preservesPositions
            ? captureNodePositions(this.cy)
            : null;
          // Full replace to preserve elements' visual ordering in Dagre layout.
          // Re-added nodes would otherwise appear at the end of Cytoscape's
          // internal collection, causing Dagre's sort hint to lose to its
          // crossing minimization heuristic.
          // This ensures we get consistent layouts for the same DAG structure.
          this.cy.elements().remove();
          this.cy.add(newElements);
          if (manualPositions) applyNodePositions(this.cy, manualPositions);
        } else {
          applyDataUpdates(this.cy, diff);
        }

        this.applyStyles(newStylesheets);
        this.popperCleanup?.();
        this.popperCleanup = setupCyPoppers(
          this.cy,
          dag,
          this.$refs.popperContainer as HTMLElement,
        );

        // Editing only a '^animate{ layout }' line leaves the element set
        // identical, so the topology check alone would never relayout and the
        // directive would appear to do nothing. Compare the resolved options so
        // an unrecognized value doesn't trigger a pointless relayout.
        const layoutSignature = getLayoutSignature(dag);
        const layoutChanged = layoutSignature !== this.previousLayoutSignature;
        this.previousLayoutSignature = layoutSignature;

        // Avoid unnecessary layout runs by checking if the topology has changed
        if (diff.topologyChanged || layoutChanged) this.runLayout();
      }

      this.refreshGifOverlays();
      this.applyCanvasBackground();
      this.previousElements = newElements;
    },

    addGhostNodes(): string[] {
      if (!this.cy) return [];
      return addDescriptionGhostNodes(this.cy, this.dag);
    },

    removeGhostNodes(ghostIds: string[]): void {
      if (!this.cy) return;
      for (const id of ghostIds) {
        this.cy.getElementById(id).remove();
      }
    },

    export(exportOptions: FileExportOptions): void {
      if (!this.cy) {
        console.error("Cytoscape instance not initialized");
        return;
      }

      // Create invisible ghost nodes with description text and styling
      // so Cytoscape's canvas-based exporters capture them natively.
      const ghostIds = this.addGhostNodes();

      let imgBlob: Blob | null;
      try {
        // The canvas copy of a GIF is suppressed while its DOM overlay is
        // alive. Put it back for the export so bitmap and SVG exports contain
        // the image (the static format can only capture one frame).
        this.setGifCanvasBackgroundsSuppressed(false);
        imgBlob = exportCyToBlob(this.cy, {
          ...exportOptions,
          backgroundColor: getCanvasBackgroundColor(this.dag),
        });
      } finally {
        this.setGifCanvasBackgroundsSuppressed(true);
        this.removeGhostNodes(ghostIds);
      }

      if (!imgBlob) return;
      const fileName = exportOptions.fileName + "." + exportOptions.fileType;
      saveAs(imgBlob, fileName);
    },
  },
});

export default AnimateRenderer;
</script>

<style scoped>
.cytoscape-wrapper {
  position: relative;
  height: 100%;
  width: 100%;
}

.cytoscape-renderer {
  position: relative;
  height: 100%;
  width: 100%;
  background-color: var(--fviz-bg);
  border: solid 1px var(--fviz-border);
  box-sizing: border-box;
}

.gif-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  pointer-events: none;
}

.popper-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.timeline-control {
  position: absolute;
  top: 50%;
  right: 16px;
  z-index: 2;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 44px;
  height: 360px;
  padding: 10px 0;
  border: 2px solid lightgreen;
  border-radius: 999px;
  background-color: #202b23;
  box-shadow:
    0 0 0 3px rgb(144 238 144 / 20%),
    0 2px 12px rgb(0 0 0 / 35%);
  transform: translateY(-50%);
}

.timeline-button {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid lightgreen;
  border-radius: 50%;
  background-color: transparent;
  color: lightgreen;
  cursor: pointer;
}

.timeline-button:hover {
  background-color: rgb(144 238 144 / 22%);
}

.timeline-button:focus-visible {
  outline: 2px solid lightgreen;
  outline-offset: 2px;
}

.timeline-button svg {
  display: block;
  width: 16px;
  height: 16px;
  fill: currentColor;
}

.timeline-slider {
  flex: 1 1 auto;
  min-height: 0;
  width: 28px;
  height: auto;
  margin: 0;
  accent-color: lightgreen;
  cursor: pointer;
  direction: ltr;
  writing-mode: vertical-lr;
}
</style>
