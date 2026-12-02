import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

/** Each allowance must name a follow-up file that can close the difference. */
export function assertOwned(todo: string, subject: string): void {
  const named = readdirSync(
    resolve(import.meta.dirname, "../../../../plans/follow-ups"),
    { withFileTypes: true },
  ).some(
    (file) =>
      file.isFile() &&
      file.name.endsWith(".md") &&
      // Match a whole filename before any description, never a filename prefix.
      (todo === file.name || todo.startsWith(file.name + " ")),
  );
  assert.ok(
    named,
    subject + ": names no follow-up file in plans/follow-ups/ — " + todo,
  );
}

/** One allowed divergence: the screen, the label, and what closes it. */
interface Allowance {
  screen: string;
  label: string;
  todo: string;
}

/**
 * Where the catalogue and the running product still disagree about what a
 * control or a state says, with the item that closes each one. A line leaves
 * this list when the application catches up; nothing may be added without an
 * item that removes it again, because an allowlist with no owner is a
 * divergence the suite has stopped reporting. A state the running route cannot
 * reach at all is redrawn rather than allowlisted.
 *
 * Check your email uses one write per control. The refused resend still needs
 * a follow-up to redraw the catalogue's earlier state body beside Resend link.
 */
export const allowed: readonly Allowance[] = [
  {
    screen: "product/account/magic-link",
    label: "We couldn’t send your link",
    todo: "magic-link-mockups-miss-write-states.md redraws the refused resend beside Resend link",
  },
  {
    screen: "product/account/magic-link",
    label: "Request another link",
    todo: "magic-link-mockups-miss-write-states.md redraws the refused resend beside Resend link",
  },
];

/** Owner declarations whose screen is still waiting on a follow-up item. */
export const allowedOwnerViolations: readonly {
  violation: string;
  todo: string;
}[] = [];

/** A pending-label presentation difference waiting on its application work. */
export interface PendingModeAllowance {
  screen: string;
  label: string;
  mockupMode: "visible" | "screen-reader-only";
  applicationMode: "visible" | "screen-reader-only";
  todo: string;
}

export const allowedPendingModes: readonly PendingModeAllowance[] = [];

/** One allowed state the product announces and the catalogue does not draw. */
interface StateAllowance {
  file: string;
  title: string;
  todo: string;
}

/**
 * States the running product has that the catalogue has never drawn, with the
 * item that draws each one. The same rule as above applies in reverse: nothing
 * may be added without an item that removes it, because a product state no
 * screen shows is a decision nobody reviewed.
 */
export const allowedStates: readonly StateAllowance[] = [
  {
    file: "viewer/panels/projects.tsx",
    title: "No workspaces yet",
    todo: "viewer-projects-without-workspaces-lacks-mockup.md draws the projects panel with no workspace at all",
  },
  {
    file: "viewer/panels/share.tsx",
    title: "Screens couldn’t load",
    todo: "share-screen-load-failure-lacks-mockup.md draws the share panel's screen list failing to load",
  },
  {
    file: "viewer/stage-view.tsx",
    title: "This project couldn’t load",
    todo: "viewer-unresolved-project-lacks-mockup.md draws the stage before it has resolved a reference",
  },
  {
    file: "viewer/panels/switcher.tsx",
    title: "More branches and pull requests",
    todo: "switcher-truncated-list-lacks-mockup.md draws the switcher's list stopping at its cap",
  },
];

/** One declared sentence the product does not write yet, and what closes it. */
interface SentenceAllowance {
  screen: string;
  sentence: string;
  todo: string;
}

/**
 * Declared sentences the catalogue draws before the application writes them,
 * with the item that brings the application to each. The rule of the lists
 * above holds here too: a line leaves when the application writes its
 * sentence, and nothing may be added without an item that removes it.
 */
export const allowedSentences: readonly SentenceAllowance[] = [];

/**
 * Labels that the drawings draw ahead of the application, while the
 * application work that draws them is still open, with the item that removes
 * each once the application writes it. The rule of `allowed` holds here too:
 * a line leaves when the application writes its label. The bar drawings draw
 * the Agent control, and the Billing drawings draw the agent pool's Save
 * limit, with its working word and operation while its write runs.
 */
export const allowedAhead: readonly Allowance[] = [
  ...["account", "account-menu", "latest", "mac-app"].map(
    (name): Allowance => ({
      screen: "product/viewer/standalone/" + name,
      label: "Agent",
      todo: "agent-control-drawn-before-the-app.md the app's bar draws the Agent control",
    }),
  ),
  ...[
    "",
    "/trial",
    "/past-due",
    "/ending",
    "/portal-opening",
    "/desktop/team",
    "/overage",
    "/overage/limit",
  ].map((situation): Allowance => ({
    screen: "product/settings/billing" + situation,
    label: "Save limit",
    todo: "agent-pool-drawn-before-the-app.md the app's Billing pane draws the agent pool",
  })),
  ...["Saving…", "Saving the overage limit"].map((label): Allowance => ({
    screen: "product/settings/billing/limit-saving",
    label,
    todo: "agent-pool-drawn-before-the-app.md the app's Billing pane draws the agent pool",
  })),
];
