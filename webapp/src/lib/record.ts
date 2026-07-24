/**
 * record.ts — the one browser-safe home for the `isRecord` narrowing helper.
 * Dependency-free (no React, no sibling modules, no Node builtins) so both
 * the browser client tsconfig project and the node-side build/plugin
 * tsconfig project can include it without pulling in anything else. The
 * node-only `src/build/devEndpointKit.ts` keeps its own copy — that module
 * lives outside this file's project and is the node-only counterpart, not a
 * consumer of it.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
