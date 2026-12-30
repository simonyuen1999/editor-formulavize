import { describe, expect, test, vi } from "vitest";
import { useUnsavedChanges } from "src/composables/useUnsavedChanges";

describe("useUnsavedChanges", () => {
  test("compares the editor text with the last clean text", () => {
    const changes = useUnsavedChanges();

    changes.markEditorClean("a()\n");

    expect(changes.isEditorDirty("a()\n")).toBe(false);
    expect(changes.isEditorDirty("a()\nb()\n")).toBe(true);
  });

  test("allows replacement without prompting when the editor is clean", async () => {
    const changes = useUnsavedChanges();
    const save = vi.fn(async () => true);
    changes.markEditorClean("a()\n");

    await expect(changes.confirmReplace("a()\n", save)).resolves.toBe(true);

    expect(changes.showUnsavedChangesPrompt.value).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  test("prompts before replacing changed content and proceeds when discarded", async () => {
    const changes = useUnsavedChanges();
    const save = vi.fn(async () => true);
    changes.markEditorClean("a()\n");

    const replacement = changes.confirmReplace("a()\nb()\n", save);
    expect(changes.showUnsavedChangesPrompt.value).toBe(true);

    changes.resolveUnsavedChangesPrompt("discard");

    await expect(replacement).resolves.toBe(true);
    expect(changes.showUnsavedChangesPrompt.value).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  test("cancelling the prompt leaves the changed content in place", async () => {
    const changes = useUnsavedChanges();
    const save = vi.fn(async () => true);
    changes.markEditorClean("a()\n");

    const replacement = changes.confirmReplace("a()\nb()\n", save);
    changes.resolveUnsavedChangesPrompt("cancel");

    await expect(replacement).resolves.toBe(false);
    expect(changes.showUnsavedChangesPrompt.value).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  test("saves before replacing when the user chooses Save", async () => {
    const changes = useUnsavedChanges();
    const save = vi.fn(async () => {
      changes.markEditorClean("a()\nb()\n");
      return true;
    });
    changes.markEditorClean("a()\n");

    const replacement = changes.confirmReplace("a()\nb()\n", save);
    changes.resolveUnsavedChangesPrompt("save");

    await expect(replacement).resolves.toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(changes.isEditorDirty("a()\nb()\n")).toBe(false);
  });

  test("does not replace when saving is cancelled or fails", async () => {
    const changes = useUnsavedChanges();
    changes.markEditorClean("a()\n");

    const cancelled = changes.confirmReplace("a()\nb()\n", async () => false);
    changes.resolveUnsavedChangesPrompt("save");
    await expect(cancelled).resolves.toBe(false);

    const failed = changes.confirmReplace("a()\nb()\n", async () => false);
    changes.resolveUnsavedChangesPrompt("save");
    await expect(failed).resolves.toBe(false);
  });
});
