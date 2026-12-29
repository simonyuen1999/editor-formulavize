import { computed, shallowRef } from "vue";
import {
  browserFileSystem,
  FileSystemAdapter,
  WorkingFileTarget,
} from "../files/fileSystemAccess";

export const NO_FILE_NAME = "No file name";
const UNTITLED_FILE_NAME = "untitled.fiz";

/**
 * Tracks the file the editor is working on and forwards the actions the File
 * menu exposes to the browser file adapter. The editor content stays in the
 * editor; callers pass it in and receive loaded text back.
 */
export function useWorkingFile(
  fileSystem: FileSystemAdapter = browserFileSystem,
) {
  const workingFile = shallowRef<WorkingFileTarget | null>(null);

  const hasWorkingFile = computed(() => workingFile.value !== null);
  const fileName = computed(() => workingFile.value?.name ?? NO_FILE_NAME);

  function newFile(): void {
    workingFile.value = null;
  }

  async function openFile(): Promise<string | null> {
    const opened = await fileSystem.openFile();
    if (!opened) return null;
    const { text, ...target } = opened;
    workingFile.value = target;
    return text;
  }

  async function saveFileAs(contents: string): Promise<boolean> {
    const suggestedName = workingFile.value?.name ?? UNTITLED_FILE_NAME;
    const saved = await fileSystem.saveFileAs(suggestedName, contents);
    if (!saved) return false;
    workingFile.value = saved;
    return true;
  }

  async function saveFile(contents: string): Promise<boolean> {
    const target = workingFile.value;
    if (!target) return saveFileAs(contents);
    workingFile.value = await fileSystem.saveFile(target, contents);
    return true;
  }

  async function describeFile(): Promise<WorkingFileTarget | null> {
    const target = workingFile.value;
    if (!target) return null;
    const described = await fileSystem.describeFile(target);
    workingFile.value = described;
    return described;
  }

  return {
    workingFile,
    hasWorkingFile,
    fileName,
    newFile,
    openFile,
    saveFile,
    saveFileAs,
    describeFile,
  };
}
