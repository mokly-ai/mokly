import "../../dom";
import "./app-page";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";
import { createElement } from "react";

import type { DesktopLocalBridge } from "../../../../../desktop/src/local-bridge";
import type { Workspace } from "../../../api/types";
import type { PaletteHost } from "../../../screens/viewer/palette-host";
import { localBridge } from "../../local/local-fixture";
import { forget, seen } from "../../press-doubles";
import { project } from "../../viewer/stage-view-fixtures";
import { localPage, mountRoute } from "../local/local-page";

const workspace: Workspace = {
  id: "workspace",
  name: "Workspace",
  slug: "workspace",
  role: "owner",
  plan: "free",
  githubInstallationState: "connected",
  version: 1,
};

const nothing = () => undefined;

/** What the palette reads; Projects reads none of it. */
const palette = {
  tabHref: () => "",
  onTab: nothing,
  screens: { status: "none", live: false },
  onSelectScreen: nothing,
  actions: {
    view: "all",
    comparable: false,
    onView: nothing,
    projects: nothing,
    settings: nothing,
    scheme: "light",
    onTheme: nothing,
    signOut: nothing,
  },
} satisfies PaletteHost;

/** Projects over the cloud viewer, in a browser or in the desktop app. */
async function projectsPanel(
  t: TestContext,
  bridge: DesktopLocalBridge | undefined,
) {
  forget();
  localPage(
    t,
    "/workspace/private-project?panel=projects",
    bridge,
    "signed-in",
    {
      "/v1/workspaces": { items: [workspace] },
      "/v1/workspaces/{workspaceId}/projects": { items: [project] },
      "/v1/github/installations": { items: [] },
    },
  );
  // The app's origin is read once, from the page, as its modules load.
  const { ViewerPanelHost } =
    await import("../../../screens/viewer/panel-host");
  const { readQuery } = await import("../../../navigation/query");
  const { cloudPanels, readViewerState } =
    await import("../../../viewer/selection");
  const defaults = { scheme: "light", publication: true } as const;
  const { state } = readViewerState(readQuery(""), defaults, cloudPanels);
  const view = await mountRoute(() =>
    createElement(ViewerPanelHost, {
      panel: "projects",
      project,
      workspaceId: workspace.id,
      live: false,
      selection: state.selection,
      defaults,
      comparable: false,
      onClose: () => undefined,
      onFollow: () => undefined,
      onSelectScreen: () => undefined,
      palette,
    }),
  );
  return view;
}

/** The labels of the footer's actions; the panel draws over the page. */
function footer() {
  const foot = document.querySelector(".fo-panel-foot");
  return [...(foot?.querySelectorAll('[role="button"], button') ?? [])].map(
    (button) => button.textContent?.trim(),
  );
}

test("a browser's Projects offers Create project and Create workspace only", async (t) => {
  await projectsPanel(t, undefined);
  assert.deepEqual(footer(), ["Create project", "Create workspace"]);
});

test("the desktop app's Projects adds Add repository, whose step enters local mode through the router", async (t) => {
  const { bridge } = localBridge({
    chooseFolder: async () => ({
      status: "read",
      folder: "/reader/code/site",
      repositoryFolder: "/reader/code/site",
      name: "site",
      configurations: ["mokly.config.json", "docs/mokly.config.json"],
    }),
  });
  const view = await projectsPanel(t, bridge);
  assert.deepEqual(footer(), [
    "Create project",
    "Create workspace",
    "Add repository",
  ]);
  await act(async () =>
    fireEvent.click(view.getByRole("button", { name: "Add repository" })),
  );
  // The router enters the step's own address, which names the step.
  assert.equal(seen.pushed.length, 1);
  const entered = new URL(seen.pushed[0] ?? "", window.location.href);
  const { addStepKey } = await import("../../../local/add-history");
  const { localStore } = await import("../../../local/store");
  const key = addStepKey(entered.pathname, entered.search);
  assert.equal(
    key === undefined ? undefined : localStore(bridge).step(key)?.kind,
    "configurations",
  );
});
