import type { Owner } from "../app-regions";

/**
 * History as the branch's commits: the tab draws its states, and every failed
 * read's Try again is the shared resource state's.
 */
const commitHistory = {
  region: "panel",
  files: ["viewer/panels/history.tsx", "components/resource-state.tsx"],
} as const;

/**
 * History's rows alone, the pinned commit and a project's uploads: the rows
 * say their mark and their status.
 */
const historyRows = {
  region: "panel",
  files: ["viewer/panels/history-rows.ts"],
} as const;

/**
 * The bar of the newest commit while it gets ready, whose words carry the
 * commit's short SHA: the slots place the offer of `viewer/latest-commit.tsx`
 * beside the pill, and the compact bar's note.
 */
const latestBar = {
  region: "bar",
  files: [
    "viewer/chrome.tsx",
    "screens/viewer/slots.tsx",
    "screens/viewer/more-menu.tsx",
  ],
} as const;

/** The bar after the newest commit could not get ready, with View latest. */
const latestFailed = {
  region: "bar",
  files: ["viewer/latest-commit.tsx", ...latestBar.files],
} as const;

/**
 * A prop edit on stored screens, which starts their live screens: the
 * package draws the Props tab, and the app does not start live screens for
 * it yet, as the same plan says. The start will come in
 * `viewer/prop-edit-start.tsx`.
 */
const propEdit = {
  region: "bar",
  pending: "viewer/prop-edit-start.tsx",
} as const;

/**
 * The drawings of the commit-keyed viewer. History is drawn by the app, and
 * the plan `plans/commit-keyed-viewer.md` of `mokly-ai/mokly-cloud` builds
 * the other app parts later.
 */
export const commitKeyedOwners = {
  "app/viewer/menus/command-palette/history": commitHistory,
  "app/viewer/menus/command-palette/history/older": historyRows,
  "app/viewer/menus/command-palette/history/uploads": historyRows,
  "app/viewer/branch/latest/waiting": latestBar,
  "app/viewer/branch/latest/starting": latestBar,
  "app/viewer/branch/latest/failed": latestFailed,
  "app/viewer/branch/props": propEdit,
  "app/viewer/branch/props/live": propEdit,
  "app/viewer/branch/props/failed": propEdit,
  "app/viewer/branch/props/no-minutes": propEdit,
} as const satisfies Record<string, Owner>;
