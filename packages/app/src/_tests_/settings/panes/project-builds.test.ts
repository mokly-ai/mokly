import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import type { Project, Workspace } from "../../../api/types";
import type { SettingsContextValue } from "../../../settings/context";
import { tabAt } from "../../page-window";
import { draw } from "../../server-render";
import { building } from "../../viewer/stage-view-fixtures";
import { signedIn } from "../../write-failure-doubles";

/**
 * The project pane's two build switches, rendered in Node: Branch builds
 * waits disabled at its stored value while Automatic builds is off, and only
 * an administrator changes either.
 */

const workspace: Workspace = {
  id: "workspace",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "team",
  githubInstallationState: "connected",
  version: 1,
};

/** The switches of `project`, in the settings host with every exit a no-op. */
async function switches(project: Project): Promise<string> {
  const { SettingsProvider } = await import("../../../settings/context");
  const { DirtyProvider } = await import("../../../settings/dirty");
  const { ProjectBuilds } =
    await import("../../../settings/panes/project-builds");
  const value: SettingsContextValue = {
    session: signedIn,
    workspaces: [workspace],
    workspace,
    reload: () => undefined,
    replaceRoute: () => undefined,
    openPaneView: () => undefined,
    closePaneView: () => undefined,
    close: () => undefined,
    leaveTo: () => undefined,
    leaveBy: (go) => go(),
    leaveConfirmed: () => undefined,
    href: () => "",
    goToPane: () => undefined,
    checkout: {
      visit: () => ({ userId: signedIn.user.id, page: undefined }),
      landingCleared: () => undefined,
    },
  };
  const settings = createElement(SettingsProvider, {
    value,
    children: createElement(ProjectBuilds, { project }),
  });
  return draw(
    { location: tabAt() },
    createElement(DirtyProvider, null, settings),
  ).html;
}

/** Each switch by its test ID: whether it is on, and whether it is disabled. */
function states(html: string): Record<string, [boolean, boolean]> {
  const found: Record<string, [boolean, boolean]> = {};
  for (const [tag] of html.matchAll(/<div [^>]*role="switch"[^>]*>/g)) {
    const id = /data-testid="([^"]+)"/.exec(tag)?.[1] ?? "";
    found[id] = [
      tag.includes('aria-checked="true"'),
      tag.includes('aria-disabled="true"'),
    ];
  }
  return found;
}

test("Branch builds is live beneath Automatic builds while Automatic builds is on", async () => {
  const html = await switches({ ...building, automaticBuilds: true });
  assert.deepEqual(states(html), {
    "automatic-builds": [true, false],
    "branch-builds": [false, false],
  });
  // Automatic builds comes first, and each switch says what it does.
  assert.ok(html.indexOf("Automatic builds") < html.indexOf("Branch builds"));
  assert.ok(html.includes("Also publish each push to other branches."));
});

test("Branch builds waits disabled at its stored value while Automatic builds is off", async () => {
  const html = await switches({
    ...building,
    automaticBuilds: false,
    branchBuilds: true,
  });
  assert.deepEqual(states(html), {
    "automatic-builds": [false, false],
    "branch-builds": [true, true],
  });
});

test("only an administrator changes either switch", async () => {
  const html = await switches({
    ...building,
    canAdmin: false,
    automaticBuilds: true,
  });
  assert.deepEqual(states(html), {
    "automatic-builds": [true, true],
    "branch-builds": [false, true],
  });
});

test("a project from an older API, without Branch builds, offers Automatic builds alone", async () => {
  // The older API refuses an update that names `branchBuilds`, so the pane
  // must not offer a switch that sends it.
  const older: Project = { ...building, automaticBuilds: true };
  Reflect.deleteProperty(older, "branchBuilds");
  const html = await switches(older);
  assert.deepEqual(states(html), { "automatic-builds": [true, false] });
  assert.ok(!html.includes("Branch builds"));
  assert.ok(!html.includes("Also publish each push to other branches."));
});
