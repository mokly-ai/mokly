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
 * The drawings of attachments, which the app does not draw yet, as the plan
 * `plans/message-attachments.md` of `mokly-ai/mokly-cloud` says: the chips
 * of the composer and of the log will come in `viewer/agent/attachments.tsx`,
 * and the larger view of a picture in `viewer/agent/attachment-view.tsx`.
 * Until then the app parity check waits for them.
 */
const attachments = {
  region: "agent",
  pending: "viewer/agent/attachments.tsx",
} as const;
const dialogAttachments = {
  region: "dialog",
  pending: "viewer/agent/attachments.tsx",
} as const;
/**
 * The drawings of a message's context, which the app does not draw yet, as
 * the plan `plans/agent-selection-context.md` of `mokly-ai/mokly-cloud`
 * says: the chip of the composer and of the log will come in
 * `viewer/agent/context.tsx`.
 */
const context = {
  region: "agent",
  pending: "viewer/agent/context.tsx",
} as const;
const dialogContext = {
  region: "dialog",
  pending: "viewer/agent/context.tsx",
} as const;
const pictureView = {
  region: "dialog",
  pending: "viewer/agent/attachment-view.tsx",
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
  "app/viewer/branch/agent": panel,
  "app/viewer/branch/agent/working": panel,
  "app/viewer/branch/agent/from-main": panel,
  "app/viewer/branch/agent/on-branch": panel,
  "app/viewer/branch/agent/reading": panel,
  "app/viewer/branch/agent/unreadable": panel,
  "app/viewer/branch/agent/subagent": panel,
  "app/viewer/branch/agent/subagent/open": panel,
  "app/viewer/branch/agent/subagent/untitled": panel,
  "app/viewer/branch/agent/subagent/running": panel,
  "app/viewer/branch/agent/reply": panel,
  "app/viewer/branch/agent/diff": panel,
  "app/viewer/branch/agent/diff/reading": diffRead,
  "app/viewer/branch/agent/diff/binary": panel,
  "app/viewer/branch/agent/diff/hunks": panel,
  "app/viewer/branch/agent/diff/no-lines": panel,
  "app/viewer/branch/agent/diff/not-found": panel,
  "app/viewer/branch/agent/diff/not-found/unavailable": panel,
  "app/viewer/branch/agent/diff/not-found/too-large": panel,
  "app/viewer/branch/agent/diff/paused": panel,
  "app/viewer/branch/agent/diff/paused/lost": panel,
  "app/viewer/branch/agent/diff/paused/failed": panel,
  "app/viewer/branch/agent/draft": panel,
  "app/viewer/branch/agent/draft/model": panel,
  "app/viewer/branch/agent/attachments": attachments,
  "app/viewer/branch/agent/attachments/uploading": attachments,
  "app/viewer/branch/agent/attachments/failed": attachments,
  "app/viewer/branch/agent/attachments/too-large": attachments,
  "app/viewer/branch/agent/attachments/no-text": attachments,
  "app/viewer/branch/agent/attachments/paste": attachments,
  "app/viewer/branch/agent/attachments/drop": attachments,
  "app/viewer/branch/agent/attached": attachments,
  "app/viewer/branch/agent/attached/reader": attachments,
  "app/viewer/branch/agent/attached/preview": pictureView,
  "app/viewer/branch/agent/attached/unloaded": attachments,
  "app/viewer/branch/agent/attached/dropped": attachments,
  "app/viewer/branch/agent/context": context,
  "app/viewer/branch/agent/context/instance": context,
  "app/viewer/branch/agent/context/screen": context,
  "app/viewer/branch/agent/context/files": context,
  "app/viewer/branch/agent/context/removed": context,
  "app/viewer/branch/agent/context/sent": context,
  "app/viewer/branch/agent/draft/spent": panel,
  "app/viewer/branch/agent/draft/sign-in": panel,
  "app/viewer/branch/agent/draft/hidden": panel,
  "app/viewer/branch/agent/history": panel,
  "app/viewer/branch/agent/history/refused": panel,
  "app/viewer/branch/agent/history/all-hidden": panel,
  "app/viewer/branch/agent/history/reviewer": panel,
  "app/viewer/branch/agent/pull-request": panel,
  "app/viewer/branch/agent/pull-request/sign-in": panel,
  "app/viewer/branch/agent/pull-request/no-commits": panel,
  "app/viewer/branch/agent/pull-request/start-branch-missing": panel,
  "app/viewer/branch/agent/pull-request/no-access": panel,
  "app/viewer/branch/agent/pull-request/failed": panel,
  "app/viewer/branch/agent/pull-request/opening": panel,
  "app/viewer/branch/agent/closed": panel,
  "app/viewer/branch/agent/paused": panel,
  "app/viewer/branch/agent/paused/limit": panel,
  "app/viewer/branch/agent/lost": panel,
  "app/viewer/branch/agent/lost/idle": panel,
  "app/viewer/branch/agent/lost/branch-merged": panel,
  "app/viewer/branch/agent/lost/branch-deleted": panel,
  "app/viewer/branch/agent/stopped": panel,
  "app/viewer/branch/agent/stopped/time-limit": panel,
  "app/viewer/branch/agent/stopped/minutes": panel,
  "app/viewer/branch/agent/stopped/credits": panel,
  "app/viewer/branch/agent/reader": panel,
  "app/viewer/branch/agent/reviewer": panel,
  "app/viewer/branch/agent/reviewer/no-sessions": panel,
  "app/viewer/branch/agent/reviewer/hidden": panel,
  "app/viewer/branch/agent/no-login": panel,
  "app/viewer/branch/agent/sign-in": panel,
  "app/viewer/branch/agent/sign-in/reader": panel,
  "app/viewer/branch/agent/sign-in/default-branch": panel,
  "app/viewer/branch/agent/refused": panel,
  "app/viewer/branch/agent/refused/workspace": panel,
  "app/viewer/branch/agent/messages-paused": panel,
  // The Team card: the tab's copy gives its title, and the one Upgrade of
  // every plan line writes the owner's way on.
  "app/viewer/branch/agent/plan": {
    region: "agent",
    files: ["viewer/agent/copy.ts", "components/checkout-upgrade.tsx"],
  },
  "app/viewer/branch/agent/plan/reader": panel,
  "app/viewer/branch/agent/credits": panel,
  "app/viewer/branch/agent/credits/low": panel,
  "app/viewer/branch/agent/credits/spent": panel,
  "app/viewer/branch/agent/credits/spent/reader": panel,
  "app/viewer/branch/agent/credits/team-spent": panel,
  "app/viewer/branch/agent/credits/team-spent/reader": panel,
  "app/viewer/branch/agent/credits/overage": panel,
  "app/viewer/branch/agent/credits/used-up": panel,
  "app/viewer/branch/agent/credits/limit": panel,
  "app/viewer/branch/agent/credits/limit/reader": panel,
  "app/viewer/branch/agent/credits/trial": panel,
  "app/viewer/branch/agent/new-branch": dialog,
  "app/viewer/branch/agent/new-branch/start-from": dialog,
  "app/viewer/branch/agent/new-branch/spent": dialogNotice,
  "app/viewer/branch/agent/new-branch/sign-in": dialogNotice,
  "app/viewer/branch/agent/new-branch/reading": dialogRead,
  "app/viewer/branch/agent/new-branch/reading/search": dialogRead,
  "app/viewer/branch/agent/new-branch/reading/failed": dialog,
  "app/viewer/branch/agent/new-branch/creating": dialog,
  "app/viewer/branch/agent/new-branch/limit": dialog,
  "app/viewer/branch/agent/new-branch/attachments": dialogAttachments,
  "app/viewer/branch/agent/new-branch/attachments/uploading": dialogAttachments,
  "app/viewer/branch/agent/new-branch/attachments/failed": dialogAttachments,
  "app/viewer/branch/agent/new-branch/attachments/too-large": dialogAttachments,
  "app/viewer/branch/agent/new-branch/attachments/no-text": dialogAttachments,
  "app/viewer/branch/agent/new-branch/attachments/paste": dialogAttachments,
  "app/viewer/branch/agent/new-branch/attachments/drop": dialogAttachments,
  "app/viewer/branch/agent/new-branch/context": dialogContext,
  // The live screens' refusal is the card that `stage.tsx` writes, in the
  // stage that the application already draws.
  "app/viewer/branch/agent/live-refused": {
    region: "stage",
    files: ["viewer/stage.tsx"],
  },
  "app/viewer/branch/agent/no-github": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
} as const satisfies Record<string, Owner>;
