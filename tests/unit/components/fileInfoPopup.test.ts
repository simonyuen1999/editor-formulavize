/* eslint-disable vue/one-component-per-file */
// @vitest-environment jsdom
import { describe, test, expect } from "vitest";
import { mount, VueWrapper } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { formatFileSize } from "src/files/fileSystemAccess";
import FileInfoPopup from "src/components/FileInfoPopup.vue";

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

function mountPopup(props: Record<string, unknown> = {}): VueWrapper {
  return mount(FileInfoPopup, {
    props: {
      showFileInfo: true,
      fileInfo: null,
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
      },
    },
  });
}

describe("FileInfoPopup", () => {
  const modified = new Date(2026, 0, 2, 3, 4, 5).getTime();
  const info = {
    name: "recipe.fiz",
    lastModified: modified,
    size: 1536,
  };

  test("shows the file name, modification time and size", () => {
    const wrapper = mountPopup({ fileInfo: info });
    const text = wrapper.text();

    expect(text).toContain("recipe.fiz");
    expect(text).not.toContain("Full path");
    expect(text).toContain(new Date(modified).toLocaleString());
    expect(text).toContain("1,536 B");
    expect(text).toContain(formatFileSize(1536));
  });

  test("renders nothing about a file when none is selected", () => {
    const wrapper = mountPopup({ fileInfo: null });

    expect(wrapper.find(".file-info").exists()).toBe(false);
  });

  test("closing the dialog emits the closed state", async () => {
    const wrapper = mountPopup({ fileInfo: info });
    const close = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Close"));
    if (!close) throw new Error("Close button not found");

    await close.trigger("click");

    expect(wrapper.emitted("update:showFileInfo")).toEqual([[false]]);
  });
});
