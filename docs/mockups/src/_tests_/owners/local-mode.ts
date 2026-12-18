import type { Owner } from "../app-regions";

/**
 * Local mode of the Mac app. The bar's local slot content, the switcher's
 * Local group, the Repositories panel with Add repository, which Projects
 * also offers, the first run with the folders that do not add, and the
 * host's states answer to the application files that draw them. The local
 * Agent tab and the start place picker are drawn ahead of the application,
 * so each answers to the file whose arrival draws it, and the parity check
 * compares it once that file exists.
 */
// The bar's local slot content: the checkout pill, which says Local, and
// More on the compact bar. The repository control and the avatar hold only
// the reader's data, so the bar's own file writes no label on this page.
const bar = {
  region: "bar",
  files: ["viewer/local/local-pill.tsx", "viewer/more-frame.tsx"],
} as const;
// Signed out, the bar's end is Sign in, which the bar's own file writes.
const signedOut = {
  region: "bar",
  files: [
    "viewer/local/local-bar.tsx",
    "viewer/local/local-pill.tsx",
    "viewer/more-frame.tsx",
  ],
} as const;
// The compact bar's More, open, with the repository row and the account
// rows that the account menu writes.
const more = {
  region: "bar",
  files: [
    "viewer/local/local-pill.tsx",
    "viewer/more-frame.tsx",
    "viewer/account-menu.tsx",
  ],
} as const;
// The switcher's search and its Local group, whose rows hold only data, so
// the search's sentence answers for the page.
const switcher = {
  region: "panel",
  files: ["viewer/local/local-switcher.tsx"],
} as const;
// What the switcher's cloud part draws in place of the published branches.
const switcherCloud = {
  region: "panel",
  files: ["viewer/local/local-switcher-cloud.tsx"],
} as const;
// The first run, in the account panel.
const firstRun = {
  region: "panelled",
  files: ["screens/local/first-run-screen.tsx"],
} as const;
// The configuration step of an add, and Choose another folder, which every
// step that does not add offers.
const configuration = {
  region: "panelled",
  files: ["screens/local/configuration-step.tsx"],
} as const;
// A step with Try again, which reads the folder again, beside Choose another
// folder.
const readAgain = {
  region: "panelled",
  files: [
    "screens/local/first-run-screen.tsx",
    "screens/local/configuration-step.tsx",
  ],
} as const;
// Repositories with Add repository.
const repositories = {
  region: "panel",
  files: ["viewer/local/repositories-panel.tsx"],
} as const;
// The desktop app's Projects, whose footer adds Add repository.
const projects = {
  region: "panel",
  files: ["viewer/local/repositories-panel.tsx", "viewer/panels/projects.tsx"],
} as const;
// The stage's card of each host state.
const host = {
  region: "stage",
  files: ["viewer/local/host-states.tsx"],
} as const;
const agent = {
  region: "agent",
  pending: "viewer/local/agent-copy.ts",
} as const;
const start = {
  region: "agent",
  pending: "viewer/local/start-place.tsx",
} as const;

export const localModeOwners = {
  "product/viewer/standalone/local": bar,
  "product/viewer/standalone/local/signed-out": signedOut,
  "product/viewer/standalone/local/repositories": repositories,
  "product/viewer/standalone/local/more": more,
  "product/viewer/standalone/local/switcher": switcher,
  "product/viewer/standalone/local/switcher/signed-out": switcherCloud,
  "product/viewer/standalone/local/switcher/offline": switcherCloud,
  "product/viewer/standalone/local/switcher/failed": switcherCloud,
  "product/viewer/standalone/local/switcher/no-project": switcherCloud,
  "product/viewer/standalone/local/first-run": firstRun,
  "product/viewer/standalone/local/first-run/adding": configuration,
  "product/viewer/standalone/local/first-run/configurations": configuration,
  "product/viewer/standalone/local/first-run/no-configuration": readAgain,
  "product/viewer/standalone/local/first-run/signed-in": projects,
  "product/viewer/standalone/local/first-run/folder": configuration,
  "product/viewer/standalone/local/first-run/folder/unreadable": readAgain,
  "product/viewer/standalone/local/first-run/folder/add-refused": configuration,
  "product/viewer/standalone/local/first-run/folder/untracked-path":
    configuration,
  "product/viewer/standalone/local/host": host,
  "product/viewer/standalone/local/host/failed": host,
  "product/viewer/standalone/local/host/cli-missing": host,
  "product/viewer/standalone/local/host/cli-old": host,
  "product/viewer/standalone/local/host/cli-new": host,
  "product/viewer/standalone/local/agent": agent,
  "product/viewer/standalone/local/agent/claude-signed-out": agent,
  "product/viewer/standalone/local/agent/api-key": agent,
  "product/viewer/standalone/local/agent/claude-missing": agent,
  "product/viewer/standalone/local/start": start,
  "product/viewer/standalone/local/start/new-worktree": start,
  "product/viewer/standalone/local/start/cloud-signed-out": start,
  "product/viewer/standalone/local/start/unpushed": start,
  "product/viewer/standalone/local/start/cloud-no-project": start,
  "product/viewer/standalone/local/start/cloud": start,
  "product/viewer/standalone/local/start/cloud/github-again": start,
  "product/viewer/standalone/local/start/cloud/no-plan": start,
  "product/viewer/standalone/local/start/cloud/not-on-github": start,
  "product/viewer/standalone/local/start/worktree": start,
  "product/viewer/standalone/local/start/worktree/failed": start,
} as const satisfies Record<string, Owner>;
