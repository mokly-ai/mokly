import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type {
  DesktopLocalBridge,
  LocalRepositories,
} from "../../../../../desktop/src/local-bridge";
import { writeLastCheckout } from "../../../navigation/last-opened";
import {
  checkoutId,
  localBridge,
  localSnapshot,
} from "../../local/local-fixture";
import { forget, seen } from "../../press-doubles";

import { localPage, mountLocal } from "./local-page";
import type { SessionAnswer } from "./local-page";

const empty: LocalRepositories = { homeFolder: "/reader", repositories: [] };

/** `/local` in the desktop app, with the bridge's answers and the session's. */
async function bareLocal(
  t: TestContext,
  overrides: Partial<DesktopLocalBridge>,
  session: SessionAnswer = "signed-out",
) {
  localStorage.clear();
  t.after(() => localStorage.clear());
  const { bridge } = localBridge({
    repositories: async () => empty,
    ...overrides,
  });
  localPage(t, "/local", bridge, session);
  // The page's own entry, which Back returns to from the first step.
  window.history.replaceState(null, "", "/local");
  return mountLocal(true);
}

type View = Awaited<ReturnType<typeof bareLocal>>;

function heading(view: View) {
  return view.queryByRole("heading", { level: 1 })?.textContent;
}

function buttons(view: View) {
  return view
    .getAllByRole("button")
    .map((button) => button.textContent?.trim());
}

async function press(view: View, name: string) {
  await act(async () => fireEvent.click(view.getByRole("button", { name })));
}

test("the bare local address shows the first run while signed out with no repository", async (t) => {
  const view = await bareLocal(t, {});
  assert.equal(heading(view), "Add a repository");
  assert.deepEqual(buttons(view), ["Choose folder", "Sign in"]);
});

test("a signed-in app with no repository goes from the bare local address to the dashboard", async (t) => {
  forget();
  await bareLocal(t, {}, "signed-in");
  assert.deepEqual(seen.replaced, ["/dashboard"]);
});

test("the bare local address opens the last shown checkout while the session read runs", async (t) => {
  localStorage.clear();
  writeLastCheckout("/git/main", checkoutId);
  t.after(() => localStorage.clear());
  const { bridge } = localBridge();
  localPage(t, "/local", bridge, "pending");
  await mountLocal(true);
  assert.equal(window.location.pathname, "/local/" + checkoutId);
});

test("each step of an add takes a history entry, a refused add keeps the step, and Back returns", async (t) => {
  const chooseFolder = t.mock.fn(async () => ({
    status: "read" as const,
    folder: "/reader/code/site",
    repositoryFolder: "/reader/code/site",
    name: "site",
    configurations: ["mokly.config.json", "docs/mokly.config.json"],
  }));
  const addRepository = t.mock.fn(async (_folder: string, _path: string) => ({
    status: "unavailable" as const,
  }));
  const view = await bareLocal(t, { chooseFolder, addRepository });
  const entries = window.history.length;

  await press(view, "Choose folder");
  assert.equal(heading(view), "Choose a configuration");
  assert.equal(view.getByText("~/code/site").textContent, "~/code/site");
  assert.equal(window.history.length, entries + 1);
  assert.equal(window.location.pathname, "/local");

  await press(view, "docs/mokly.config.json");
  await press(view, "Open");
  assert.deepEqual(
    addRepository.mock.calls.map(({ arguments: args }) => args),
    [["/reader/code/site", "docs/mokly.config.json"]],
  );
  assert.equal(
    view.getByRole("alert").textContent,
    "Mokly couldn’t add this repository.",
  );
  assert.equal(heading(view), "Choose a configuration");
  assert.equal(window.history.length, entries + 1);

  await act(async () => window.history.back());
  assert.equal(heading(view), "Add a repository");
});

test("an added repository opens its checkout in place of the step", async (t) => {
  let added = false;
  const view = await bareLocal(t, {
    repositories: async () =>
      added ? localSnapshot({ state: "starting" }) : empty,
    chooseFolder: async () => ({
      status: "read",
      folder: "/git/main",
      repositoryFolder: "/git/main",
      name: "My repository",
      configurations: ["mokly.config.json"],
    }),
    addRepository: async () => {
      added = true;
      return {
        status: "added",
        repository: localSnapshot({ state: "starting" }).repositories[0],
        checkoutId,
      };
    },
  });
  const entries = window.history.length;
  await press(view, "Choose folder");
  assert.equal(window.location.pathname, "/local/" + checkoutId);
  assert.equal(window.history.length, entries);
});

test("a folder in no Git repository names the folder and offers only another folder", async (t) => {
  const view = await bareLocal(t, {
    chooseFolder: async () => ({
      status: "not-repository",
      folder: "/reader/Downloads/site-main",
    }),
  });
  await press(view, "Choose folder");
  assert.equal(heading(view), "Choose a folder in a Git repository");
  assert.equal(
    view.getByText("~/Downloads/site-main").textContent,
    "~/Downloads/site-main",
  );
  assert.deepEqual(buttons(view), ["Choose another folder"]);
});

test("Try again on a folder that the dialog could not read opens the dialog again", async (t) => {
  const chooseFolder = t.mock.fn(async () => ({
    status: "unavailable" as const,
  }));
  const readFolder = t.mock.fn(async (_folder: string) => ({
    status: "unavailable" as const,
  }));
  const view = await bareLocal(t, { chooseFolder, readFolder });
  await press(view, "Choose folder");
  assert.equal(heading(view), "Mokly couldn’t read this folder");
  assert.deepEqual(buttons(view), ["Try again", "Choose another folder"]);
  await press(view, "Try again");
  assert.equal(chooseFolder.mock.callCount(), 2);
  assert.equal(readFolder.mock.callCount(), 0);
});

test("a step that an add from another page holds shows at the bare local address on the router's entry", async (t) => {
  const { bridge } = localBridge({ repositories: async () => empty });
  localPage(t, "/workspace/project", bridge);
  const { pushAddStep } = await import("../../../local/add-history");
  const { localStore } = await import("../../../local/store");
  const store = localStore(bridge);
  pushAddStep(
    store,
    { kind: "not-repository", folder: "/reader/Downloads/site-main" },
    (path) => window.history.pushState(null, "", path),
  );
  const view = await mountLocal(true);
  assert.equal(heading(view), "Choose a folder in a Git repository");
  assert.equal(store.held(), undefined);
  // The router's entry holds the step: leaving it and coming back shows it.
  await act(async () => {
    window.history.pushState(null, "", "/local/" + checkoutId);
    window.history.back();
  });
  assert.equal(heading(view), "Choose a folder in a Git repository");
});
