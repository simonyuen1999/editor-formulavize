// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import {
  browserFileSystem,
  WorkingFileTarget,
} from "src/files/fileSystemAccess";

interface FakeHandle {
  handle: FileSystemFileHandle;
  contents: () => string;
  modified: () => number;
}

function fakeHandle(name: string, initial = ""): FakeHandle {
  let contents = initial;
  let modified = 1_000;
  const handle = {
    kind: "file",
    name,
    getFile: vi.fn(async () => ({
      name,
      lastModified: modified,
      size: contents.length,
      text: async () => contents,
    })),
    createWritable: vi.fn(async () => ({
      write: vi.fn(async (chunk: string) => {
        contents = String(chunk);
        modified += 1;
      }),
      close: vi.fn(async () => {}),
    })),
  };
  return {
    handle: handle as unknown as FileSystemFileHandle,
    contents: () => contents,
    modified: () => modified,
  };
}

type PickerWindow = Window & {
  showOpenFilePicker: ReturnType<typeof vi.fn>;
  showSaveFilePicker: ReturnType<typeof vi.fn>;
};

function pickerWindow(): PickerWindow {
  return window as unknown as PickerWindow;
}

function abortError(): Error {
  return Object.assign(new Error("cancelled"), { name: "AbortError" });
}

beforeEach(() => {
  Object.defineProperty(window, "showOpenFilePicker", {
    value: vi.fn(),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(window, "showSaveFilePicker", {
    value: vi.fn(),
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  delete (window as Partial<PickerWindow>).showOpenFilePicker;
  delete (window as Partial<PickerWindow>).showSaveFilePicker;
});

describe("browserFileSystem", () => {
  test("openFile reads the picked file and records its metadata", async () => {
    const { handle } = fakeHandle("sample.fiz", "f()\n");
    pickerWindow().showOpenFilePicker.mockResolvedValue([handle]);

    const opened = await browserFileSystem.openFile();

    expect(opened).toMatchObject({
      name: "sample.fiz",
      text: "f()\n",
      size: 4,
      handle,
    });
    expect(pickerWindow().showOpenFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({
        multiple: false,
        types: [
          expect.objectContaining({
            accept: { "text/plain": [".fiz"] },
          }),
        ],
      }),
    );
  });

  test("openFile treats a dismissed picker as no selection", async () => {
    pickerWindow().showOpenFilePicker.mockRejectedValue(abortError());

    await expect(browserFileSystem.openFile()).resolves.toBeNull();
  });

  test("openFile propagates unexpected picker failures", async () => {
    pickerWindow().showOpenFilePicker.mockRejectedValue(new Error("denied"));

    await expect(browserFileSystem.openFile()).rejects.toThrow("denied");
  });

  test("saveFileAs writes the file and returns fresh metadata", async () => {
    const fake = fakeHandle("notes.fiz", "old");
    pickerWindow().showSaveFilePicker.mockResolvedValue(fake.handle);

    const saved = await browserFileSystem.saveFileAs("notes", "new text");

    expect(pickerWindow().showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: "notes" }),
    );
    expect(fake.contents()).toBe("new text");
    expect(saved).toMatchObject({
      name: "notes.fiz",
      size: "new text".length,
      handle: fake.handle,
    });
  });

  test("saveFileAs does not prefill the .fiz extension twice", async () => {
    const fake = fakeHandle("notes.fiz", "old");
    pickerWindow().showSaveFilePicker.mockResolvedValue(fake.handle);

    const saved = await browserFileSystem.saveFileAs("notes.fiz", "new text");

    expect(pickerWindow().showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: "notes" }),
    );
    expect(saved?.name).toBe("notes.fiz");
  });

  test("saveFileAs returns null when the picker is dismissed", async () => {
    pickerWindow().showSaveFilePicker.mockRejectedValue(abortError());

    await expect(
      browserFileSystem.saveFileAs("notes.fiz", "text"),
    ).resolves.toBeNull();
  });

  test("saveFile writes through the handle it already has", async () => {
    const fake = fakeHandle("notes.fiz", "old");
    const target: WorkingFileTarget = {
      name: "notes.fiz",
      lastModified: 1_000,
      size: 3,
      handle: fake.handle,
    };

    const saved = await browserFileSystem.saveFile(target, "updated");

    expect(fake.contents()).toBe("updated");
    expect(saved.lastModified).toBe(fake.modified());
    expect(saved.size).toBe("updated".length);
  });

  test("describeFile refreshes metadata from the handle", async () => {
    const fake = fakeHandle("notes.fiz", "hello");
    const target: WorkingFileTarget = {
      name: "notes.fiz",
      lastModified: 0,
      size: 0,
      handle: fake.handle,
    };

    const described = await browserFileSystem.describeFile(target);

    expect(described).toMatchObject({
      name: "notes.fiz",
      lastModified: fake.modified(),
      size: 5,
    });
  });

  test("describeFile keeps cached metadata if the file cannot be read", async () => {
    const handle = {
      name: "gone.fiz",
      kind: "file",
      getFile: vi.fn(async () => {
        throw new Error("missing");
      }),
    } as unknown as FileSystemFileHandle;
    const target: WorkingFileTarget = {
      name: "gone.fiz",
      lastModified: 123,
      size: 456,
      handle,
    };

    const described = await browserFileSystem.describeFile(target);

    expect(described).toMatchObject({
      name: "gone.fiz",
      lastModified: 123,
      size: 456,
    });
  });
});
