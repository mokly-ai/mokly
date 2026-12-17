import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import type { Project, Workspace } from "../../../api/types";
import type { SettingsContextValue } from "../../../settings/context";
import { building } from "../../viewer/stage-view-fixtures";
import { signedIn } from "../../write-failure-doubles";

/*
 * The project pane's two build switches in a DOM, pressed: each sends its
 * own field through the full project update, Branch builds waits while the
 * Automatic builds write runs, and Automatic builds stays live while the
 * Branch builds write runs. Expo Router resolves to the press doubles; the
 * API holds every request through a middleware.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    return next(specifier, context);
  },
});

const workspace: Workspace = {
  id: "workspace",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "team",
  githubInstallationState: "connected",
  version: 1,
};

/** Hold every request, and keep the body each one sent. */
function heldApi(t: TestContext): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = [];
  const mock: Middleware = {
    async onRequest({ request }) {
      bodies.push((await request.clone().json()) as Record<string, unknown>);
      return new Promise<Response>(() => undefined);
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });
  return bodies;
}

/** The switches of `project` in the settings host, every exit a no-op. */
async function mount(project: Project): Promise<void> {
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
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(
        DirtyProvider,
        null,
        createElement(SettingsProvider, {
          value,
          children: createElement(ProjectBuilds, { project }),
        }),
      ),
    }),
  );
}

/** Press one switch by its test ID and let its request start. */
async function press(testID: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testID));
    await setImmediate();
    await setImmediate();
  });
}

function disabled(testID: string): boolean {
  return screen.getByTestId(testID).getAttribute("aria-disabled") === "true";
}

/** The project fields that every build switch sends beside its own. */
const fields = {
  name: building.name,
  slug: building.slug,
  visibility: building.visibility,
  requireApproval: building.requireApproval,
  version: building.version,
};

test("Branch builds sends its own field, and Automatic builds stays live while it saves", async (t) => {
  const bodies = heldApi(t);
  await mount({ ...building, automaticBuilds: true });
  await press("branch-builds");
  assert.deepEqual(bodies, [{ ...fields, branchBuilds: true }]);
  assert.equal(disabled("branch-builds"), true);
  assert.equal(disabled("automatic-builds"), false);
  await press("automatic-builds");
  assert.deepEqual(bodies[1], { ...fields, automaticBuilds: false });
});

test("Branch builds waits while the Automatic builds write runs", async (t) => {
  const bodies = heldApi(t);
  await mount({ ...building, automaticBuilds: true });
  assert.equal(disabled("branch-builds"), false);
  await press("automatic-builds");
  assert.deepEqual(bodies, [{ ...fields, automaticBuilds: false }]);
  assert.equal(disabled("branch-builds"), true);
});
