/* eslint-disable vue/one-component-per-file */
// @vitest-environment jsdom
import { describe, test, expect } from "vitest";
import { mount, VueWrapper } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import EditorMenuBar from "src/components/EditorMenuBar.vue";

// The menu bar only uses Vuetify for the overlay menus. Rendering the slots
// inline keeps the test independent of Vuetify's overlay setup.
const VMenuStub = defineComponent({
  name: "VMenu",
  setup(_, { slots }) {
    return () =>
      h("div", { class: "v-menu-stub" }, [
        slots.activator?.({ props: {} }),
        h("div", { class: "v-menu-content" }, slots.default?.()),
      ]);
  },
});
const VListStub = defineComponent({
  name: "VList",
  setup(_, { slots }) {
    return () => h("div", { class: "v-list-stub" }, slots.default?.());
  },
});
const VListItemStub = defineComponent({
  name: "VListItem",
  setup(_, { slots, attrs }) {
    return () => h("button", { type: "button", ...attrs }, slots.default?.());
  },
});
const VListItemTitleStub = defineComponent({
  name: "VListItemTitle",
  setup(_, { slots }) {
    return () => h("span", slots.default?.());
  },
});
const VIconStub = defineComponent({
  name: "VIcon",
  setup() {
    return () => h("span", { class: "v-icon-stub" });
  },
});

function mountMenu(props: Record<string, unknown> = {}): VueWrapper {
  return mount(EditorMenuBar, {
    props: {
      fileName: "No file name",
      hasWorkingFile: false,
      ...props,
    },
    global: {
      stubs: {
        VMenu: VMenuStub,
        VList: VListStub,
        VListItem: VListItemStub,
        VListItemTitle: VListItemTitleStub,
        VIcon: VIconStub,
      },
    },
  });
}

function buttonWithText(wrapper: VueWrapper, text: string) {
  const button = wrapper
    .findAll("button")
    .find((candidate) => candidate.text() === text);
  if (!button) throw new Error(`No button labelled "${text}"`);
  return button;
}

describe("EditorMenuBar", () => {
  test("shows the placeholder when no working file is assigned", () => {
    const wrapper = mountMenu();

    expect(wrapper.text()).toContain("No file name");
    expect(wrapper.find(".file-name").element.tagName).toBe("SPAN");
  });

  test("places the file name on the right side of the menu bar", () => {
    const wrapper = mountMenu({
      fileName: "recipe.fiz",
      hasWorkingFile: true,
    });
    const bar = wrapper.find(".editor-menu-bar");
    const first = bar.element.firstElementChild;
    const last = bar.element.lastElementChild;

    expect(first?.tagName).toBe("A");
    expect(last?.classList.contains("file-name")).toBe(true);
  });

  test("shows the working file name", () => {
    const wrapper = mountMenu({
      fileName: "recipe.fiz",
      hasWorkingFile: true,
    });

    expect(wrapper.find(".file-name").text()).toBe("recipe.fiz");
  });

  test("Formulavize opens the documentation in a new tab", () => {
    const wrapper = mountMenu();
    const link = wrapper.find('a[href="https://docs.formulavize.com/"]');

    expect(link.exists()).toBe(true);
    expect(link.attributes("target")).toBe("_blank");
    expect(link.attributes("rel")).toContain("noopener");
  });

  test("every File entry is present and enabled", async () => {
    const wrapper = mountMenu();

    for (const [label, event] of [
      ["New", "new"],
      ["Open", "open"],
      ["Save", "save"],
      ["Save As", "save-as"],
      ["Print", "print"],
    ] as const) {
      const entry = buttonWithText(wrapper, label);
      expect(entry.attributes("disabled")).toBeUndefined();
      await entry.trigger("click");
      expect(wrapper.emitted(event)).toHaveLength(1);
    }

    expect(wrapper.text()).toContain("Edit");
    expect(textOf(wrapper, "Undo")).toBeTruthy();
  });

  test("Edit entries emit their commands", async () => {
    const wrapper = mountMenu();

    for (const [label, event] of [
      ["Undo", "undo"],
      ["Redo", "redo"],
      ["Copy", "copy"],
      ["Paste", "paste"],
      ["Select All", "select-all"],
    ] as const) {
      await buttonWithText(wrapper, label).trigger("click");
      expect(wrapper.emitted(event)).toHaveLength(1);
    }
  });

  test("clicking the working file name asks for file information", async () => {
    const wrapper = mountMenu({
      fileName: "recipe.fiz",
      hasWorkingFile: true,
    });
    const fileName = wrapper.find(".file-name");

    expect(fileName.element.tagName).toBe("BUTTON");
    await fileName.trigger("click");

    expect(wrapper.emitted("file-info")).toHaveLength(1);
  });
});

function textOf(wrapper: VueWrapper, text: string): boolean {
  return wrapper
    .findAll("button")
    .some((candidate) => candidate.text() === text);
}
