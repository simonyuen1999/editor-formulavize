import { describe, test, expect, vi } from "vitest";
import { useWorkingFile, NO_FILE_NAME } from "src/composables/useWorkingFile";
import {
  FileSystemAdapter,
  OpenedFile,
  WorkingFileTarget,
} from "src/files/fileSystemAccess";

function target(overrides: Partial<WorkingFileTarget> = {}): WorkingFileTarget {
  return {
    name: "recipe.fiz",
    lastModified: 100,
    size: 12,
    ...overrides,
  };
}

function openedFile(overrides: Partial<OpenedFile> = {}): OpenedFile {
  return { ...target(), text: "f()\n", ...overrides };
}

function fakeFileSystem(overrides: Partial<FileSystemAdapter> = {}) {
  const adapter: FileSystemAdapter = {
    openFile: vi.fn(async () => openedFile()),
    saveFileAs: vi.fn(async (name: string) => target({ name })),
    saveFile: vi.fn(async (current: WorkingFileTarget) => ({
      ...current,
      lastModified: 200,
    })),
    describeFile: vi.fn(async (current: WorkingFileTarget) => ({
      ...current,
      lastModified: 300,
    })),
    ...overrides,
  };
  return adapter;
}

describe("useWorkingFile", () => {
  test("starts without a working file and shows the placeholder name", () => {
    const { hasWorkingFile, fileName } = useWorkingFile(fakeFileSystem());

    expect(hasWorkingFile.value).toBe(false);
    expect(fileName.value).toBe(NO_FILE_NAME);
  });

  test("openFile loads text, assigns the working file, and shows its name", async () => {
    const adapter = fakeFileSystem();
    const { openFile, hasWorkingFile, fileName, workingFile } =
      useWorkingFile(adapter);

    const text = await openFile();

    expect(text).toBe("f()\n");
    expect(hasWorkingFile.value).toBe(true);
    expect(fileName.value).toBe("recipe.fiz");
    expect(workingFile.value?.name).toBe("recipe.fiz");
  });

  test("a cancelled open leaves the working file alone", async () => {
    const adapter = fakeFileSystem({
      openFile: vi.fn(async () => null),
    });
    const { openFile, hasWorkingFile, fileName } = useWorkingFile(adapter);

    await expect(openFile()).resolves.toBeNull();
    expect(hasWorkingFile.value).toBe(false);
    expect(fileName.value).toBe(NO_FILE_NAME);
  });

  test("newFile forgets the working file", async () => {
    const { openFile, newFile, hasWorkingFile, fileName } =
      useWorkingFile(fakeFileSystem());
    await openFile();

    newFile();

    expect(hasWorkingFile.value).toBe(false);
    expect(fileName.value).toBe(NO_FILE_NAME);
  });

  test("Save without a working file asks for a name and adopts the result", async () => {
    const adapter = fakeFileSystem();
    const { saveFile, fileName } = useWorkingFile(adapter);

    await expect(saveFile("f()\n")).resolves.toBe(true);

    expect(adapter.saveFileAs).toHaveBeenCalledWith("untitled.fiz", "f()\n");
    expect(adapter.saveFile).not.toHaveBeenCalled();
    expect(fileName.value).toBe("untitled.fiz");
  });

  test("Save writes to the assigned file and refreshes its metadata", async () => {
    const adapter = fakeFileSystem();
    const { openFile, saveFile, workingFile } = useWorkingFile(adapter);
    await openFile();

    await expect(saveFile("g()\n")).resolves.toBe(true);

    expect(adapter.saveFile).toHaveBeenCalledWith(
      expect.objectContaining({ name: "recipe.fiz" }),
      "g()\n",
    );
    expect(workingFile.value?.lastModified).toBe(200);
  });

  test("Save As uses the current name and replaces the working file", async () => {
    const adapter = fakeFileSystem({
      saveFileAs: vi.fn(async (name: string) => target({ name })),
    });
    const { openFile, saveFileAs, workingFile, fileName } =
      useWorkingFile(adapter);
    await openFile();

    await expect(saveFileAs("h()\n")).resolves.toBe(true);

    expect(adapter.saveFileAs).toHaveBeenCalledWith("recipe.fiz", "h()\n");
    expect(workingFile.value?.name).toBe("recipe.fiz");
    expect(fileName.value).toBe("recipe.fiz");
  });

  test("a cancelled Save As keeps the previous working file", async () => {
    const adapter = fakeFileSystem({
      saveFileAs: vi.fn(async () => null),
    });
    const { openFile, saveFileAs, workingFile } = useWorkingFile(adapter);
    await openFile();
    const before = workingFile.value;

    await expect(saveFileAs("h()\n")).resolves.toBe(false);

    expect(workingFile.value).toBe(before);
  });

  test("describeFile refreshes and returns the file information", async () => {
    const adapter = fakeFileSystem();
    const { openFile, describeFile, workingFile } = useWorkingFile(adapter);
    await openFile();

    const described = await describeFile();

    expect(described?.lastModified).toBe(300);
    expect(workingFile.value?.lastModified).toBe(300);
  });

  test("describeFile is a no-op without a working file", async () => {
    const adapter = fakeFileSystem();
    const { describeFile } = useWorkingFile(adapter);

    await expect(describeFile()).resolves.toBeNull();
    expect(adapter.describeFile).not.toHaveBeenCalled();
  });
});
