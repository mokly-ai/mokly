import type { Owner } from "../app-regions";

/**
 * Local mode of the Mac app is drawn ahead of the application, so each of
 * its screens answers to the application file whose arrival draws it, and
 * the parity check compares it once that file exists: the bar's local slot
 * content, the switcher's Local group, the Repositories panel with Add
 * repository, which Projects also offers, the first run, the host's states,
 * the local Agent tab and the start place picker.
 */
const bar = { region: "bar", pending: "viewer/local/local-bar.tsx" } as const;
const switcher = {
  region: "panel",
  pending: "viewer/local/local-switcher.tsx",
} as const;
const firstRun = {
  region: "panelled",
  pending: "screens/local/first-run-screen.tsx",
} as const;
const repositories = {
  region: "panel",
  pending: "viewer/local/repositories-panel.tsx",
} as const;
const host = {
  region: "stage",
  pending: "viewer/local/host-states.tsx",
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
  "product/viewer/standalone/local/signed-out": bar,
  "product/viewer/standalone/local/repositories": repositories,
  "product/viewer/standalone/local/more": bar,
  "product/viewer/standalone/local/switcher": switcher,
  "product/viewer/standalone/local/switcher/signed-out": switcher,
  "product/viewer/standalone/local/switcher/offline": switcher,
  "product/viewer/standalone/local/switcher/no-project": switcher,
  "product/viewer/standalone/local/first-run": firstRun,
  "product/viewer/standalone/local/first-run/adding": firstRun,
  "product/viewer/standalone/local/first-run/configurations": firstRun,
  "product/viewer/standalone/local/first-run/no-configuration": firstRun,
  "product/viewer/standalone/local/first-run/signed-in": repositories,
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
