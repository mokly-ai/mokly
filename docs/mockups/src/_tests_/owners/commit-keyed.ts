import type { Owner } from "../app-regions";

/**
 * History as the branch's commits, which the app does not draw yet, as the
 * plan `plans/commit-keyed-viewer.md` of `mokly-ai/mokly-cloud` says: its
 * History tab still lists publications, and the commit rows will come in
 * `viewer/panels/history-commits.tsx`. Until then the app parity check waits
 * for them.
 */
const commitHistory = {
  region: "panel",
  pending: "viewer/panels/history-commits.tsx",
} as const;

/**
 * The newest commit while it gets ready and after it could not, which the
 * app does not draw yet, as the plan `plans/commit-keyed-viewer.md` of
 * `mokly-ai/mokly-cloud` says: the offer will come in
 * `viewer/latest-commit.tsx`.
 */
const latestBar = {
  region: "bar",
  pending: "viewer/latest-commit.tsx",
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
 * The drawings of the commit-keyed viewer, whose app parts the same plan
 * builds later.
 */
export const commitKeyedOwners = {
  "app/viewer/menus/command-palette/history": commitHistory,
  "app/viewer/menus/command-palette/history/older": commitHistory,
  "app/viewer/menus/command-palette/history/uploads": commitHistory,
  "app/viewer/branch/latest/waiting": latestBar,
  "app/viewer/branch/latest/starting": latestBar,
  "app/viewer/branch/latest/failed": latestBar,
  "app/viewer/branch/props": propEdit,
  "app/viewer/branch/props/live": propEdit,
  "app/viewer/branch/props/failed": propEdit,
  "app/viewer/branch/props/no-minutes": propEdit,
} as const satisfies Record<string, Owner>;
