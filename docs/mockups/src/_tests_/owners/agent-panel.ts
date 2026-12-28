import type { Owner } from "../app-regions";

/**
 * The application files that draw the agents panel. The Agent tab of
 * `viewer/agent-panel.tsx` writes every label of its region in
 * `viewer/agent/copy.ts`, so that file answers for the panel's drawings. The
 * bar of a member with no connected GitHub account is the bar that the
 * application already draws, so the slot bar's files answer for it, as for
 * the other drawings whose subject is the bar.
 */
const panel = { region: "agent", files: ["viewer/agent/copy.ts"] } as const;
/**
 * The drawings of a message's context and files: `viewer/agent/context.tsx`
 * and `viewer/agent/attachments.tsx` draw the chips of the composer and of
 * the log, with the words of `viewer/agent/copy.ts`, which answers for them,
 * as for the panel.
 */
const attachments = panel;
const context = panel;
/**
 * The larger view of a picture, whose name and size come from the file: the
 * panel's frame writes its Close.
 */
const pictureView = {
  region: "dialog",
  files: ["viewer/panel.tsx"],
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
  "app/viewer/branch/agent/context/files": attachments,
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
