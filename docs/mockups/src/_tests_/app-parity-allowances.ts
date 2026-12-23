/*
 * The `todo` of each allowance below names the follow-up item that closes it:
 * its file name in `plans/follow-ups/`, then any description. The follow-up
 * items are private, so a test of the private repository,
 * `apps/app-browser-tests/src/_tests_/app-parity-follow-ups.test.ts`, checks
 * that each named item exists.
 */

/**
 * The catalogue draws Continue with Google on sign in and sign up before the
 * application does: the application milestone of Google sign-in writes the
 * control, its three situations and its notice, and removes these lines.
 */
const googleSignIn =
  "google-sign-in-app-entry.md draws Continue with Google and its situations on the application's sign in and sign up";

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
  ...[
    "app/account/sign-in",
    "app/account/sign-in/github-connecting",
    "app/account/sign-in/github-refused",
    "app/account/sign-in/github-opens-soon",
    "app/account/sign-in/google-opens-soon",
    "app/account/sign-in/address-refused",
    "app/account/sign-in/preview-password",
    "app/account/sign-in/preview-password/password-refused",
    "app/account/sign-in/preview-password/failure",
    "app/account/sign-in/preview-password/signing-in",
    "app/account/sign-up",
    "app/account/sign-up/github-connecting",
    "app/account/sign-up/github-refused",
    "app/account/sign-up/github-opens-soon",
    "app/account/sign-up/google-opens-soon",
    "app/account/sign-up/address-refused",
  ].map((screen) => ({
    screen,
    label: "Continue with Google",
    todo: googleSignIn,
  })),
  ...[
    "app/account/sign-in/google-connecting",
    "app/account/sign-up/google-connecting",
  ].map((screen) => ({
    screen,
    label: "Connecting to Google",
    todo: googleSignIn,
  })),
  {
    screen: "app/account/magic-link",
    label: "We couldn’t send your link",
    todo: "magic-link-mockups-miss-write-states.md redraws the refused resend beside Resend link",
  },
  {
    screen: "app/account/magic-link",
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
    file: "viewer/panels/palette-screens.tsx",
    title: "No screens to search",
    todo: "viewer-palette-screens-without-index-lacks-mockup.md draws the palette's Screens tab on a branch whose catalogue the app does not read",
  },
  {
    file: "viewer/panels/palette-screens.tsx",
    title: "Open the catalogue in its own tab",
    todo: "viewer-palette-screens-catalogue-states-lack-mockup.md draws the palette's Screens tab while the browser blocks the catalogue's cookie",
  },
  {
    file: "viewer/panels/projects.tsx",
    title: "No workspaces yet",
    todo: "viewer-projects-without-workspaces-lacks-mockup.md draws the projects panel with no workspace at all",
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
export const allowedSentences: readonly SentenceAllowance[] = [
  {
    screen: "app/account/sign-in/google-opens-soon",
    sentence: "Google sign-in opens soon. Continue with your email address.",
    todo: googleSignIn,
  },
  {
    screen: "app/account/sign-up/google-opens-soon",
    sentence: "Google sign-in opens soon. Continue with your email address.",
    todo: googleSignIn,
  },
];
