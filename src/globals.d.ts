// Injected by Vite `define` (see vite.config.ts). Undefined outside a build/dev
// context, so always read it through a `typeof` guard.
declare const __DEFAULT_DECK__: string | undefined;
declare const __SHUTTLE_DECK__: string | null | undefined;

// File System Access API entry point (Chromium only; absent in Firefox and
// Safari). The handle types themselves come from lib.dom.
interface Window {
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
}
