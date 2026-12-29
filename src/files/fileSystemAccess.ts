// Browser-side file access for the working `.fiz` file.
//
// Chromium's File System Access API is the only web API that can write back to
// a file the user picked. Where the picker is unavailable (Safari, Firefox, an
// insecure context) the adapter degrades to a file input for Open and a download
// for Save; the browser gives a web page no way to overwrite such a file in
// place.
//
// A browser deliberately withholds the directory a picked file lives in, so the
// working file is tracked by its name, metadata and, where available, a handle.

export const FIZ_FILE_EXTENSION = ".fiz";

export interface FileInfo {
  /** File name without any directory. */
  name: string;
  /** Milliseconds since the Unix epoch. */
  lastModified: number;
  /** Size in bytes. */
  size: number;
}

export interface WorkingFileTarget extends FileInfo {
  /** Present when the file came from the File System Access API. */
  handle?: FileSystemFileHandle;
  /** Present when the file came from a plain `<input type="file">`. */
  file?: File;
}

export interface OpenedFile extends WorkingFileTarget {
  text: string;
}

export interface FileSystemAdapter {
  openFile(): Promise<OpenedFile | null>;
  saveFileAs(
    suggestedName: string,
    contents: string,
  ): Promise<WorkingFileTarget | null>;
  saveFile(
    target: WorkingFileTarget,
    contents: string,
  ): Promise<WorkingFileTarget>;
  describeFile(target: WorkingFileTarget): Promise<WorkingFileTarget>;
}

interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface OpenFilePickerOptions {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: FilePickerAcceptType[];
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: FilePickerAcceptType[];
}

interface FilePickerWindow {
  showOpenFilePicker?: (
    options?: OpenFilePickerOptions,
  ) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (
    options?: SaveFilePickerOptions,
  ) => Promise<FileSystemFileHandle>;
}

const FIZ_FILE_TYPE: FilePickerAcceptType = {
  description: "Formulavize fiz file",
  accept: { "text/plain": [FIZ_FILE_EXTENSION] },
};

function pickerWindow(): FilePickerWindow {
  return window as unknown as FilePickerWindow;
}

function supportsFileSystemAccess(): boolean {
  if (typeof window === "undefined") return false;
  return (
    typeof pickerWindow().showOpenFilePicker === "function" &&
    typeof pickerWindow().showSaveFilePicker === "function"
  );
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/** Append the default `.fiz` extension when it is not already there. */
export function ensureFizExtension(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return `untitled${FIZ_FILE_EXTENSION}`;
  if (trimmed.toLowerCase().endsWith(FIZ_FILE_EXTENSION)) return trimmed;
  return `${trimmed}${FIZ_FILE_EXTENSION}`;
}

/**
 * Display a byte count with thousands separators, e.g. `1,536 B`.
 * The requested `[#,]###` format is always the raw byte count, not a scaled
 * KB/MB value.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown";
  const rounded = Math.round(bytes);
  const grouped = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${grouped} B`;
}

async function handleMetadata(
  handle: FileSystemFileHandle,
): Promise<WorkingFileTarget> {
  const file = await handle.getFile();
  return {
    name: handle.name,
    lastModified: file.lastModified,
    size: file.size,
    handle,
  };
}

async function writeHandle(
  handle: FileSystemFileHandle,
  contents: string,
): Promise<void> {
  const writable = await handle.createWritable();
  try {
    await writable.write(contents);
  } finally {
    await writable.close();
  }
}

function openWithFileInput(): Promise<OpenedFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = FIZ_FILE_EXTENSION;
    input.style.display = "none";

    const cleanup = () => input.remove();

    input.addEventListener("change", () => {
      void (async () => {
        const file = input.files?.[0];
        cleanup();
        if (!file) {
          resolve(null);
          return;
        }
        try {
          const text = await file.text();
          resolve({
            name: file.name,
            lastModified: file.lastModified,
            size: file.size,
            text,
            file,
          });
        } catch (error) {
          reject(error);
        }
      })();
    });
    input.addEventListener("cancel", () => {
      cleanup();
      resolve(null);
    });

    document.body.appendChild(input);
    input.click();
  });
}

function downloadFile(name: string, contents: string): WorkingFileTarget {
  const fileName = ensureFizExtension(name);
  const blob = new Blob([contents], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke after the browser has had a chance to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return {
    name: fileName,
    lastModified: Date.now(),
    size: blob.size,
  };
}

async function openFile(): Promise<OpenedFile | null> {
  if (!supportsFileSystemAccess()) return openWithFileInput();
  try {
    const handles = await pickerWindow().showOpenFilePicker!({
      multiple: false,
      types: [FIZ_FILE_TYPE],
    });
    const handle = handles[0];
    if (!handle) return null;
    const file = await handle.getFile();
    const text = await file.text();
    return {
      name: handle.name,
      lastModified: file.lastModified,
      size: file.size,
      text,
      handle,
    };
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}

/**
 * The save picker gets the base name only. The picker's accepted `.fiz` type
 * supplies the extension; passing a name that already ends in `.fiz` makes
 * some macOS dialogs append it a second time (`notes.fiz.fiz`).
 */
function savePickerName(name: string): string {
  const ensured = ensureFizExtension(name);
  const base = ensured.slice(0, -FIZ_FILE_EXTENSION.length);
  return base || "untitled";
}

async function saveFileAs(
  suggestedName: string,
  contents: string,
): Promise<WorkingFileTarget | null> {
  const name = ensureFizExtension(suggestedName);
  if (!supportsFileSystemAccess()) return downloadFile(name, contents);
  try {
    const handle = await pickerWindow().showSaveFilePicker!({
      suggestedName: savePickerName(name),
      types: [FIZ_FILE_TYPE],
    });
    await writeHandle(handle, contents);
    return await handleMetadata(handle);
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}

async function saveFile(
  target: WorkingFileTarget,
  contents: string,
): Promise<WorkingFileTarget> {
  if (target.handle) {
    await writeHandle(target.handle, contents);
    return await handleMetadata(target.handle);
  }
  // A file opened through `<input type="file">` can only be read. Downloading
  // is the closest a browser can get to writing it back.
  return downloadFile(target.name, contents);
}

async function describeFile(
  target: WorkingFileTarget,
): Promise<WorkingFileTarget> {
  if (target.handle) {
    try {
      return await handleMetadata(target.handle);
    } catch {
      // The file may have been moved, deleted, or the permission revoked.
      // Keep the metadata we last saw rather than failing the popup.
      return { ...target };
    }
  }
  return { ...target };
}

export const browserFileSystem: FileSystemAdapter = {
  openFile,
  saveFileAs,
  saveFile,
  describeFile,
};
