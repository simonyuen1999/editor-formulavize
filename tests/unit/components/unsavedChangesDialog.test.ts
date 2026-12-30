/* eslint-disable vue/one-component-per-file */
// @vitest-environment jsdom
import { describe, test, expect } from "vitest";
import { mount, VueWrapper } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import UnsavedChangesDialog from "src/components/UnsavedChangesDialog.vue";

const PassThroughStub = (name: string) =>
  defineComponent({
    name,
    setup(_, { slots, attrs }) {
      return () => h("div", attrs, slots.default?.());
    },
  });

const VBtnStub = defineComponent({
  name: "VBtn",
  setup(_, { slots, attrs }) {
    return () => h("button", { type: "button", ...attrs }, slots.default?.());
  },
});

function mountDialog(props: Record<string, unknown> = {}): VueWrapper {
  return mount(UnsavedChangesDialog, {
    props: {
      show: true,
      fileName: "No file name",
      hasWorkingFile: false,
      ...props,
    },
    global: {
      stubs: {
        VDialog: PassThroughStub("VDialog"),
        VCard: PassThroughStub("VCard"),
        VCardTitle: PassThroughStub("VCardTitle"),
        VCardText: PassThroughStub("VCardText"),
        VCardActions: PassThroughStub("VCardActions"),
        VBtn: VBtnStub,
        VIcon: PassThroughStub("VIcon"),
        VSpacer: PassThroughStub("VSpacer"),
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

describe("UnsavedChangesDialog", () => {
  test("names the working file in the save prompt", () => {
    const wrapper = mountDialog({
      fileName: "recipe.fiz",
      hasWorkingFile: true,
    });

    expect(wrapper.text()).toContain(
      "Save changes to recipe.fiz before continuing?",
    );
    expect(wrapper.text()).toContain(
      "If you don't save, your changes will be lost.",
    );
  });

  test("refers to an unnamed document instead of a file", () => {
    const wrapper = mountDialog();

    expect(wrapper.text()).toContain(
      "Save changes to this document before continuing?",
    );
    expect(wrapper.text()).not.toContain("No file name");
  });

  test("offers Save, Don't Save and Cancel", async () => {
    const wrapper = mountDialog({
      fileName: "recipe.fiz",
      hasWorkingFile: true,
    });

    for (const [label, event] of [
      ["Save", "save"],
      ["Don't Save", "discard"],
      ["Cancel", "cancel"],
    ] as const) {
      await buttonWithText(wrapper, label).trigger("click");
      expect(wrapper.emitted(event)).toHaveLength(1);
    }
  });
});
