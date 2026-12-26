import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, test } from "node:test";

import { render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import type { ReactElement } from "react";

import { transportError } from "../../../api/errors";
import type { Role, Workspace } from "../../../api/types";
import type { SettingsContextValue } from "../../../settings/context";
import { answers, failures } from "../../resource-doubles";
import { project } from "../../viewer/stage-view-fixtures";

/**
 * A fact's control says an action, such as "Change", so a reader who reaches
 * it by Tab hears what it acts on from the fact's label, the name of the group
 * around it. Each case draws the real pane with its reads answered.
 */

const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
const resourceDoubles = new URL("../../resource-doubles.ts", import.meta.url)
  .href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    const resolved = next(specifier, context);
    return resolved.url.endsWith("/src/data/use-resource.ts")
      ? { url: resourceDoubles, shortCircuit: true }
      : resolved;
  },
});

afterEach(() => {
  answers.clear();
  failures.clear();
});

const unread = transportError("accounts-read");

function workspace(role: Role): Workspace {
  return {
    id: "01994f10-0000-7000-8000-000000000062",
    name: "Acme",
    slug: "acme",
    role,
    plan: "team",
    githubInstallationState: "absent",
    version: 1,
  };
}

/** Draw one pane inside the settings surface that hosts it. */
async function draw(pane: ReactElement): Promise<void> {
  const { SettingsProvider } = await import("../../../settings/context");
  const { DirtyProvider } = await import("../../../settings/dirty");
  const surface = {
    goToPane: () => undefined,
    openPaneView: () => undefined,
    reload: () => undefined,
  } as Partial<SettingsContextValue> as SettingsContextValue;
  render(
    createElement(
      DirtyProvider,
      null,
      createElement(SettingsProvider, { value: surface, children: pane }),
    ),
  );
}

/** The labels of the controls in the group with one name. */
function controls(name: string): (string | null)[] {
  return within(screen.getByRole("group", { name }))
    .getAllByRole("button")
    .map((button) => button.textContent);
}

test("the Workspace pane's Change, Try again and Manage are in groups named by their facts", async () => {
  const { WorkspacePane } =
    await import("../../../settings/panes/workspace-pane");
  failures.set("installations:", unread);
  await draw(createElement(WorkspacePane, { workspace: workspace("owner") }));
  assert.deepEqual(controls("Slug"), ["Change"]);
  assert.deepEqual(controls("GitHub accounts"), ["Try again", "Manage"]);
});

test("a member's Workspace pane draws no group around a fact that holds no control", async () => {
  const { WorkspacePane } =
    await import("../../../settings/panes/workspace-pane");
  await draw(createElement(WorkspacePane, { workspace: workspace("member") }));
  assert.ok(screen.getByText("Slug"));
  assert.ok(screen.getByText("GitHub accounts"));
  assert.equal(screen.queryAllByRole("group").length, 0);
});

test("the Project pane's Change is in a group named Slug", async () => {
  const { ProjectPane } = await import("../../../settings/panes/project-pane");
  await draw(
    createElement(ProjectPane, { project: { ...project, canAdmin: true } }),
  );
  assert.deepEqual(controls("Slug"), ["Change"]);
});

test("the install step's Try again is in a group named App", async () => {
  const { Suspension } =
    await import("../../../screens/account/install-suspension");
  render(
    createElement(Suspension, {
      list: { status: "error", error: unread },
      onRetry: () => undefined,
    }),
  );
  assert.deepEqual(controls("App"), ["Try again"]);
});

test("the install step draws no group around App while the link's read runs", async () => {
  const { Suspension } =
    await import("../../../screens/account/install-suspension");
  render(
    createElement(Suspension, {
      list: { status: "loading" },
      onRetry: () => undefined,
    }),
  );
  assert.ok(screen.getByText("App"));
  assert.equal(screen.queryAllByRole("group").length, 0);
});
