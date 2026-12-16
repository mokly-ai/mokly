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

/**
 * The model menu with favourites and the face of a model of the model list,
 * which the application draws in Milestone 5 of the Codex sessions plan.
 */
const modelMenu = {
  region: "agent",
  pending: "viewer/agent/model-menu.tsx",
} as const;
const dialogModel = {
  region: "dialog",
  pending: "viewer/agent/model-menu.tsx",
} as const;

export const agentPanelOwners = {
  "product/viewer/standalone/agent": panel,
  "product/viewer/standalone/agent/working": panel,
  "product/viewer/standalone/agent/build-failed": panel,
  "product/viewer/standalone/agent/reading": panel,
  "product/viewer/standalone/agent/unreadable": panel,
  "product/viewer/standalone/agent/subagent": panel,
  "product/viewer/standalone/agent/subagent/open": panel,
  "product/viewer/standalone/agent/subagent/untitled": panel,
  "product/viewer/standalone/agent/subagent/running": panel,
  "product/viewer/standalone/agent/diff": panel,
  "product/viewer/standalone/agent/diff/reading": diffRead,
  "product/viewer/standalone/agent/diff/binary": panel,
  "product/viewer/standalone/agent/diff/hunks": panel,
  "product/viewer/standalone/agent/diff/no-lines": panel,
  "product/viewer/standalone/agent/diff/not-found": panel,
  "product/viewer/standalone/agent/diff/not-found/unavailable": panel,
  "product/viewer/standalone/agent/diff/not-found/too-large": panel,
  "product/viewer/standalone/agent/diff/paused": panel,
  "product/viewer/standalone/agent/diff/paused/lost": panel,
  "product/viewer/standalone/agent/diff/paused/failed": panel,
  "product/viewer/standalone/agent/draft": panel,
  "product/viewer/standalone/agent/draft/attach": panel,
  "product/viewer/standalone/agent/draft/model": panel,
  "product/viewer/standalone/agent/draft/spent": panel,
  "product/viewer/standalone/agent/draft/sign-in": panel,
  "product/viewer/standalone/agent/draft/hidden": panel,
  "product/viewer/standalone/agent/history": panel,
  "product/viewer/standalone/agent/history/refused": panel,
  "product/viewer/standalone/agent/history/all-hidden": panel,
  "product/viewer/standalone/agent/history/reviewer": panel,
  "product/viewer/standalone/agent/pull-request": panel,
  "product/viewer/standalone/agent/pull-request/sign-in": panel,
  "product/viewer/standalone/agent/pull-request/no-commits": panel,
  "product/viewer/standalone/agent/pull-request/start-branch-missing": panel,
  "product/viewer/standalone/agent/pull-request/no-access": panel,
  "product/viewer/standalone/agent/pull-request/failed": panel,
  "product/viewer/standalone/agent/pull-request/opening": panel,
  "product/viewer/standalone/agent/closed": panel,
  "product/viewer/standalone/agent/paused": panel,
  "product/viewer/standalone/agent/paused/limit": panel,
  "product/viewer/standalone/agent/lost": panel,
  "product/viewer/standalone/agent/stopped": panel,
  "product/viewer/standalone/agent/stopped/time-limit": panel,
  "product/viewer/standalone/agent/stopped/minutes": panel,
  "product/viewer/standalone/agent/stopped/credits": panel,
  "product/viewer/standalone/agent/reader": panel,
  "product/viewer/standalone/agent/reviewer": panel,
  "product/viewer/standalone/agent/reviewer/no-sessions": panel,
  "product/viewer/standalone/agent/reviewer/hidden": panel,
  "product/viewer/standalone/agent/no-login": panel,
  "product/viewer/standalone/agent/sign-in": panel,
  "product/viewer/standalone/agent/sign-in/reader": panel,
  "product/viewer/standalone/agent/sign-in/default-branch": panel,
  "product/viewer/standalone/agent/refused": panel,
  "product/viewer/standalone/agent/refused/workspace": panel,
  "product/viewer/standalone/agent/codex": panel,
  "product/viewer/standalone/agent/codex/failed": panel,
  "product/viewer/standalone/agent/codex/refused": panel,
  "product/viewer/standalone/agent/codex/workspace": panel,
  // The Codex no-login title, "Codex runs on your own login", which the
  // application writes in Milestone 5 of the Codex sessions plan.
  "product/viewer/standalone/agent/codex/no-login": {
    region: "agent",
    pending: "viewer/agent/codex-no-login.ts",
  },
  "product/viewer/standalone/agent/model": modelMenu,
  "product/viewer/standalone/agent/model/all-models": modelMenu,
  "product/viewer/standalone/agent/model/effort": modelMenu,
  "product/viewer/standalone/agent/model/no-favourites": modelMenu,
  "product/viewer/standalone/agent/model/draft": modelMenu,
  "product/viewer/standalone/agent/draft/codex": modelMenu,
  "product/viewer/standalone/agent/draft/codex/moved": modelMenu,
  "product/viewer/standalone/agent/draft/codex/first-session": modelMenu,
  // The Team card: the tab's copy gives its title, and the one Upgrade of
  // every plan line writes the owner's way on.
  "product/viewer/standalone/agent/plan": {
    region: "agent",
    files: ["viewer/agent/copy.ts", "components/checkout-upgrade.tsx"],
  },
  "product/viewer/standalone/agent/plan/reader": panel,
  "product/viewer/standalone/agent/credits": panel,
  "product/viewer/standalone/agent/credits/low": panel,
  "product/viewer/standalone/agent/credits/spent": panel,
  "product/viewer/standalone/agent/credits/spent/reader": panel,
  "product/viewer/standalone/agent/credits/team-spent": panel,
  "product/viewer/standalone/agent/credits/team-spent/reader": panel,
  "product/viewer/standalone/agent/credits/overage": panel,
  "product/viewer/standalone/agent/credits/used-up": panel,
  "product/viewer/standalone/agent/credits/limit": panel,
  "product/viewer/standalone/agent/credits/limit/reader": panel,
  "product/viewer/standalone/agent/credits/trial": panel,
  "product/viewer/standalone/agent/new-branch": dialog,
  "product/viewer/standalone/agent/new-branch/start-from": dialog,
  "product/viewer/standalone/agent/new-branch/attach": dialog,
  "product/viewer/standalone/agent/new-branch/spent": dialogNotice,
  "product/viewer/standalone/agent/new-branch/sign-in": dialogNotice,
  "product/viewer/standalone/agent/new-branch/reading": dialogRead,
  "product/viewer/standalone/agent/new-branch/reading/search": dialogRead,
  "product/viewer/standalone/agent/new-branch/reading/failed": dialog,
  "product/viewer/standalone/agent/new-branch/creating": dialog,
  "product/viewer/standalone/agent/new-branch/limit": dialog,
  "product/viewer/standalone/agent/new-branch/codex": dialogModel,
  // The live screens' refusal is the card that `stage.tsx` writes, in the
  // stage that the application already draws.
  "product/viewer/standalone/agent/live-refused": {
    region: "stage",
    files: ["viewer/stage.tsx"],
  },
  "product/viewer/standalone/agent/no-github": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
} as const satisfies Record<string, Owner>;
