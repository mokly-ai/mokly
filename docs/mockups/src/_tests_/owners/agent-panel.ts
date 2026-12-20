import type { Owner } from "../app-regions";

/**
 * The application files that draw the agents panel and the New branch
 * dialog. The Agent tab of `viewer/agent-panel.tsx` writes every label of its
 * region in `viewer/agent/copy.ts`, so that file answers for the panel's
 * drawings. The New branch dialog of `viewer/panels/new-branch.tsx` writes
 * every word of its own in `viewer/panels/new-branch-copy.ts`, such as
 * Create, but the name of its reads of the branches, which
 * `viewer/panels/start-from-list.tsx` writes at its wait. Its field, its foot
 * and its notices say the words of the Agent tab's composer and notices, so
 * those two files answer for the dialog, from its top row on, and the
 * notices' file alone where a notice stands in place of the field and the
 * foot. The bar of a member with no connected GitHub account has no + and no
 * Agent tab, which the application's bar already draws, so the slot bar's
 * files answer for it, as for the other drawings whose subject is the bar.
 */
const panel = { region: "agent", files: ["viewer/agent/copy.ts"] } as const;
const dialog = {
  region: "dialog",
  files: ["viewer/panels/new-branch-copy.ts", "viewer/agent/copy.ts"],
} as const;
const dialogNotice = {
  region: "dialog",
  files: ["viewer/agent/copy.ts"],
} as const;
/**
 * The dialog's reads of the branches: `viewer/panels/start-from-list.tsx`
 * writes the name of each read of the branches at its `Pending`, which the
 * top row's wait and the Start from list's wait both draw, and the dialog's
 * copy answers for every other word.
 */
const dialogRead = {
  region: "dialog",
  files: [...dialog.files, "viewer/panels/start-from-list.tsx"],
} as const;
/**
 * The wait of a changed file's diff: `viewer/agent/file-diff.tsx`, which
 * draws the diff of a pressed chip, writes the name of its wait, and the
 * tab's copy answers for every other word of the tab's region.
 */
const diffRead = {
  region: "agent",
  files: ["viewer/agent/copy.ts", "viewer/agent/file-diff.tsx"],
} as const;

export const agentPanelOwners = {
  "viewer/standalone/agent": panel,
  "viewer/standalone/agent/working": panel,
  "viewer/standalone/agent/build-failed": panel,
  "viewer/standalone/agent/from-main": panel,
  "viewer/standalone/agent/reading": panel,
  "viewer/standalone/agent/unreadable": panel,
  "viewer/standalone/agent/subagent": panel,
  "viewer/standalone/agent/subagent/open": panel,
  "viewer/standalone/agent/subagent/untitled": panel,
  "viewer/standalone/agent/subagent/running": panel,
  "viewer/standalone/agent/diff": panel,
  "viewer/standalone/agent/diff/reading": diffRead,
  "viewer/standalone/agent/diff/binary": panel,
  "viewer/standalone/agent/diff/hunks": panel,
  "viewer/standalone/agent/diff/no-lines": panel,
  "viewer/standalone/agent/diff/not-found": panel,
  "viewer/standalone/agent/diff/not-found/unavailable": panel,
  "viewer/standalone/agent/diff/not-found/too-large": panel,
  "viewer/standalone/agent/diff/paused": panel,
  "viewer/standalone/agent/diff/paused/lost": panel,
  "viewer/standalone/agent/diff/paused/failed": panel,
  "viewer/standalone/agent/draft": panel,
  "viewer/standalone/agent/draft/attach": panel,
  "viewer/standalone/agent/draft/model": panel,
  "viewer/standalone/agent/draft/spent": panel,
  "viewer/standalone/agent/draft/sign-in": panel,
  "viewer/standalone/agent/draft/hidden": panel,
  "viewer/standalone/agent/history": panel,
  "viewer/standalone/agent/history/refused": panel,
  "viewer/standalone/agent/history/all-hidden": panel,
  "viewer/standalone/agent/history/reviewer": panel,
  "viewer/standalone/agent/pull-request": panel,
  "viewer/standalone/agent/pull-request/sign-in": panel,
  "viewer/standalone/agent/pull-request/no-commits": panel,
  "viewer/standalone/agent/pull-request/start-branch-missing": panel,
  "viewer/standalone/agent/pull-request/no-access": panel,
  "viewer/standalone/agent/pull-request/failed": panel,
  "viewer/standalone/agent/pull-request/opening": panel,
  "viewer/standalone/agent/closed": panel,
  "viewer/standalone/agent/paused": panel,
  "viewer/standalone/agent/paused/limit": panel,
  "viewer/standalone/agent/lost": panel,
  "viewer/standalone/agent/stopped": panel,
  "viewer/standalone/agent/stopped/time-limit": panel,
  "viewer/standalone/agent/stopped/minutes": panel,
  "viewer/standalone/agent/stopped/credits": panel,
  "viewer/standalone/agent/reader": panel,
  "viewer/standalone/agent/reviewer": panel,
  "viewer/standalone/agent/reviewer/no-sessions": panel,
  "viewer/standalone/agent/reviewer/hidden": panel,
  "viewer/standalone/agent/no-login": panel,
  "viewer/standalone/agent/sign-in": panel,
  "viewer/standalone/agent/sign-in/reader": panel,
  "viewer/standalone/agent/sign-in/default-branch": panel,
  "viewer/standalone/agent/refused": panel,
  "viewer/standalone/agent/refused/workspace": panel,
  // The Team card: the tab's copy gives its title, and the one Upgrade of
  // every plan line writes the owner's way on.
  "viewer/standalone/agent/plan": {
    region: "agent",
    files: ["viewer/agent/copy.ts", "components/checkout-upgrade.tsx"],
  },
  "viewer/standalone/agent/plan/reader": panel,
  "viewer/standalone/agent/credits": panel,
  "viewer/standalone/agent/credits/low": panel,
  "viewer/standalone/agent/credits/spent": panel,
  "viewer/standalone/agent/credits/spent/reader": panel,
  "viewer/standalone/agent/credits/team-spent": panel,
  "viewer/standalone/agent/credits/team-spent/reader": panel,
  "viewer/standalone/agent/credits/overage": panel,
  "viewer/standalone/agent/credits/used-up": panel,
  "viewer/standalone/agent/credits/limit": panel,
  "viewer/standalone/agent/credits/limit/reader": panel,
  "viewer/standalone/agent/credits/trial": panel,
  "viewer/standalone/agent/new-branch": dialog,
  "viewer/standalone/agent/new-branch/start-from": dialog,
  "viewer/standalone/agent/new-branch/attach": dialog,
  "viewer/standalone/agent/new-branch/spent": dialogNotice,
  "viewer/standalone/agent/new-branch/sign-in": dialogNotice,
  "viewer/standalone/agent/new-branch/reading": dialogRead,
  "viewer/standalone/agent/new-branch/reading/search": dialogRead,
  "viewer/standalone/agent/new-branch/reading/failed": dialog,
  "viewer/standalone/agent/new-branch/creating": dialog,
  "viewer/standalone/agent/new-branch/limit": dialog,
  // The live screens' refusal is the card that `stage.tsx` writes, in the
  // stage that the application already draws.
  "viewer/standalone/agent/live-refused": {
    region: "stage",
    files: ["viewer/stage.tsx"],
  },
  "viewer/standalone/agent/no-github": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
} as const satisfies Record<string, Owner>;
