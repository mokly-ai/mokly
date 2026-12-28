import type { Owner } from "../app-regions";

/**
 * The drawings of the threads, which the app does not draw yet, as the plan
 * `plans/threads.md` of `mokly-ai/mokly-cloud` says: the panel over the
 * catalogue will come in `viewer/threads/threads-panel.tsx`, the New thread
 * box in `viewer/threads/new-thread.tsx`, and the command palette's Threads
 * tab in `viewer/panels/palette-threads.tsx`. The palette's History tab waits
 * with it, because its empty state leads to that tab. Until then the app
 * parity check waits for them.
 */
const panel = {
  region: "panel",
  pending: "viewer/threads/threads-panel.tsx",
} as const;
const box = {
  region: "dialog",
  pending: "viewer/threads/new-thread.tsx",
} as const;
const palette = {
  region: "panel",
  pending: "viewer/panels/palette-threads.tsx",
} as const;

export const viewerThreadsOwners = {
  "app/viewer/threads": panel,
  "app/viewer/threads/empty": panel,
  "app/viewer/threads/loading": panel,
  "app/viewer/threads/error": panel,
  "app/viewer/threads/many": panel,
  "app/viewer/threads/reader": panel,
  "app/viewer/threads/started": panel,
  "app/viewer/threads/starting": panel,
  "app/viewer/threads/unpublished": panel,
  "app/viewer/threads/menu": panel,
  "app/viewer/threads/menu/rename": panel,
  "app/viewer/threads/menu/branch": panel,
  "app/viewer/threads/new": box,
  "app/viewer/threads/new/title": box,
  "app/viewer/threads/new/message": box,
  "app/viewer/threads/new/start-from": box,
  "app/viewer/threads/new/creating": box,
  "app/viewer/threads/new/blank": box,
  "app/viewer/threads/new/failed": box,
  "app/viewer/threads/new/failed/limit": box,
  "app/viewer/threads/new/failed/spent": box,
  "app/viewer/threads/new/failed/sign-in": box,
  "app/viewer/threads/new/branches": box,
  "app/viewer/threads/new/branches/failed": box,
  "app/viewer/threads/new/attachments": box,
  "app/viewer/threads/new/attachments/uploading": box,
  "app/viewer/threads/new/attachments/failed": box,
  "app/viewer/threads/new/attachments/too-large": box,
  "app/viewer/threads/new/attachments/no-text": box,
  "app/viewer/threads/new/attachments/paste": box,
  "app/viewer/threads/new/attachments/drop": box,
  "app/viewer/threads/new/context": box,
  "app/viewer/menus/command-palette/threads": palette,
  "app/viewer/menus/command-palette/threads/empty": palette,
  "app/viewer/menus/command-palette/threads/loading": palette,
  "app/viewer/menus/command-palette/threads/error": palette,
  "app/viewer/menus/command-palette/threads/search": palette,
  "app/viewer/menus/command-palette/threads/no-branches": palette,
  "app/viewer/menus/command-palette/history": palette,
} as const satisfies Record<string, Owner>;
