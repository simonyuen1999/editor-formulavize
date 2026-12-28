// @vitest-environment jsdom
import { afterEach, describe, expect, test } from "vitest";
import { flushPromises, mount, VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import {
  ExportFormat,
  RendererPlugin,
} from "@formulavize/renderer-api-formulavize";
import RendererSelectPopup from "src/components/RendererSelectPopup.vue";

// jsdom does not implement the visualViewport API Vuetify's overlay
// positioning reads when the dialog opens.
if (!window.visualViewport) {
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: {
      width: window.innerWidth,
      height: window.innerHeight,
      offsetLeft: 0,
      offsetTop: 0,
      pageLeft: 0,
      pageTop: 0,
      scale: 1,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  });
}

const cytoscapePlugin = {
  name: "cytoscape",
  displayName: "Cytoscape Renderer",
  component: { name: "cytoscape-component" },
  supportedExportFormats: [ExportFormat.PNG],
} as RendererPlugin;
const minimalPlugin = {
  name: "minimal",
  displayName: "Minimal Example Renderer",
  component: { name: "minimal-component" },
  supportedExportFormats: [ExportFormat.TXT],
} as RendererPlugin;
const testPlugins = [cytoscapePlugin, minimalPlugin];

const vuetify = createVuetify({ components, directives });
let wrapper: VueWrapper | null = null;

async function mountPopup(
  props: Record<string, unknown> = {},
): Promise<VueWrapper> {
  wrapper = mount(RendererSelectPopup, {
    attachTo: document.body,
    props: {
      showRendererSelect: true,
      rendererPlugins: testPlugins,
      activeRendererName: "cytoscape",
      ...props,
    },
    global: { plugins: [vuetify] },
  });
  await flushPromises();
  await nextTick();
  return wrapper;
}

function radios(): HTMLInputElement[] {
  return Array.from(
    document.body.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
  );
}

function button(text: string): HTMLButtonElement {
  const match = Array.from(document.body.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.includes(text),
  );
  if (!match) throw new Error(`Button "${text}" not found`);
  return match;
}

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = "";
});

describe("RendererSelectPopup", () => {
  test("lists every registered renderer and starts on the active one", async () => {
    await mountPopup();

    expect(document.body.textContent).toContain(
      "Cytoscape Renderer (^cytoscape)",
    );
    expect(document.body.textContent).toContain(
      "Minimal Example Renderer (^minimal)",
    );
    expect(radios()).toHaveLength(2);
    expect(radios()[0].checked).toBe(true);
  });

  test("emits the chosen renderer only after Confirm is clicked", async () => {
    const popup = await mountPopup();

    radios()[1].click();
    await nextTick();
    expect(popup.emitted("renderer-selected")).toBeUndefined();

    button("Confirm").click();
    await nextTick();

    expect(popup.emitted("renderer-selected")).toEqual([["minimal"]]);
    expect(popup.emitted("update:showRendererSelect")).toEqual([[false]]);
  });

  test("Cancel closes without changing the renderer", async () => {
    const popup = await mountPopup();

    radios()[1].click();
    await nextTick();
    button("Cancel").click();
    await nextTick();

    expect(popup.emitted("renderer-selected")).toBeUndefined();
    expect(popup.emitted("update:showRendererSelect")).toEqual([[false]]);
  });

  test("reopening starts from the then-active renderer, not the cancelled choice", async () => {
    const popup = await mountPopup();

    radios()[1].click();
    await nextTick();
    button("Cancel").click();
    await nextTick();

    await popup.setProps({ showRendererSelect: false });
    await popup.setProps({
      showRendererSelect: true,
      activeRendererName: "minimal",
    });
    await flushPromises();
    await nextTick();

    expect(radios()[1].checked).toBe(true);
  });
});
