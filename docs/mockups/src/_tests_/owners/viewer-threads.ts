import type { Owner } from "../app-regions";

/**
 * The application files that draw the threads. Every word of the panel and of
 * the New thread box is in `viewer/threads/copy.ts`, and the notices and the
 * attachments of the box say the words of the Agent tab's composer.
 */
const words = "viewer/threads/copy.ts";
const panel = { region: "threads", files: [words] } as const;
const box = {
  region: "dialog",
  files: [words, "viewer/agent/copy.ts"],
} as const;
const palette = {
  region: "panel",
  files: [words, "viewer/panels/palette-tabs.ts"],
} as const;

export const viewerThreadsOwners = {
  "app/viewer/threads": {
    region: "threads",
    files: [words, "viewer/threads/threads-panel.tsx"],
  },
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
  "app/viewer/threads/new/failed/no-start-branch": box,
  "app/viewer/threads/new/failed/limit": box,
  "app/viewer/threads/new/failed/spent": box,
  "app/viewer/threads/new/failed/sign-in": {
    region: "dialog",
    files: ["viewer/agent/copy.ts"],
  },
  "app/viewer/threads/new/paused": box,
  "app/viewer/threads/new/paused/no-login": box,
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
  "app/viewer/menus/command-palette/threads": {
    region: "panel",
    files: [...palette.files, "viewer/panels/palette-threads.tsx"],
  },
  "app/viewer/menus/command-palette/threads/search": palette,
  "app/viewer/menus/command-palette/threads/no-branches": {
    region: "panel",
    files: ["viewer/panels/palette-threads.tsx"],
  },
  "app/viewer/menus/command-palette/history": {
    region: "panel",
    files: ["viewer/panels/history.tsx", "components/resource-state.tsx"],
  },
} as const satisfies Record<string, Owner>;
