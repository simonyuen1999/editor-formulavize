import { ref } from "vue";

export type UnsavedChangesDecision = "save" | "discard" | "cancel";

/**
 * Tracks the text the editor last loaded or saved and asks the user what to do
 * before replacing editor content that has changed since then.
 */
export function useUnsavedChanges() {
  const showUnsavedChangesPrompt = ref(false);
  const cleanText = ref("");
  let resolvePrompt: ((decision: UnsavedChangesDecision) => void) | null = null;

  function markEditorClean(text: string): void {
    cleanText.value = text;
  }

  function isEditorDirty(text: string): boolean {
    return text !== cleanText.value;
  }

  /**
   * Resolves `true` when the caller may replace the editor content: either it
   * is unchanged, the user discarded the changes, or saving succeeded.
   */
  async function confirmReplace(
    currentText: string,
    save: () => Promise<boolean>,
  ): Promise<boolean> {
    if (!isEditorDirty(currentText)) return true;

    showUnsavedChangesPrompt.value = true;
    try {
      const decision = await new Promise<UnsavedChangesDecision>((resolve) => {
        resolvePrompt = resolve;
      });
      if (decision === "save") return await save();
      return decision === "discard";
    } finally {
      showUnsavedChangesPrompt.value = false;
      resolvePrompt = null;
    }
  }

  function resolveUnsavedChangesPrompt(decision: UnsavedChangesDecision): void {
    const resolve = resolvePrompt;
    resolvePrompt = null;
    showUnsavedChangesPrompt.value = false;
    resolve?.(decision);
  }

  return {
    showUnsavedChangesPrompt,
    markEditorClean,
    isEditorDirty,
    confirmReplace,
    resolveUnsavedChangesPrompt,
  };
}
