// Injected by Vite `define` (see vite.config.ts). Undefined outside a build/dev
// context, so always read it through a `typeof` guard.
declare const __DEFAULT_DECK__: string | undefined;
declare const __SHUTTLE_DECK__: string | null | undefined;
declare const __SHUTTLE_EXPORT_SETTINGS__:
  | { settings: import("./persistence/exportSidecar").ExportSettings; masterBytes: Record<string, number> }
  | null
  | undefined;
