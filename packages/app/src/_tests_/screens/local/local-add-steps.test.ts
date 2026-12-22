import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import { checkoutId, localBridge } from "../../local/local-fixture";

import {
  bareLocal,
  buttons,
  chooseConfig,
  configPath,
  dialog,
  empty,
  folder,
  heading,
  press,
} from "./first-run-page";
import { localPage, mountLocal } from "./local-page";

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

  await chooseConfig(view, "docs/mokly.config.json");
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
test("Back and Forward show the step of each entry, also when the entries keep the router's id", async (t) => {
  const view = await bareLocal(
    t,
    {
      chooseFolder: dialog([
        { status: "not-repository", folder: "/reader/Downloads/one" },
        { status: "not-repository", folder: "/reader/Downloads/two" },
      ]),
    },
    "signed-out",
    { id: "router-local" },
  );
  await press(view, "Choose folder");
  await press(view, "Choose another folder");
  assert.equal(folder(view), "~/Downloads/two");

  await act(async () => window.history.back());
  assert.equal(folder(view), "~/Downloads/one");
  await act(async () => window.history.forward());
  assert.equal(folder(view), "~/Downloads/two");
  await act(async () => window.history.go(-2));
  assert.equal(heading(view), "Add a repository");
});

test("a step stays on its entry after the router writes its own state over it", async (t) => {
  const view = await bareLocal(
    t,
    {
      chooseFolder: dialog([
        { status: "not-repository", folder: "/reader/Downloads/one" },
      ]),
    },
    "signed-out",
    { id: "router-local" },
  );
  await press(view, "Choose folder");
  // The router replaces the entry with its own state, then the reader leaves
  // for a checkout and comes back, as a Forward from another page does.
  await act(async () => {
    window.history.replaceState(
      { id: "router-step" },
      "",
      window.location.href,
    );
    window.history.pushState(
      { id: "router-checkout" },
      "",
      "/local/" + checkoutId,
    );
  });
  await act(async () => window.history.back());
  assert.equal(heading(view), "Choose a folder in a Git repository");
  assert.equal(folder(view), "~/Downloads/one");
});

test("each folder's configuration step holds its own Config path, also after Back", async (t) => {
  const read = (name: string) => ({
    status: "read" as const,
    folder: `/reader/code/${name}`,
    repositoryFolder: `/reader/code/${name}`,
    name,
    configurations: ["mokly.config.json", `${name}/mokly.config.json`],
  });
  const addRepository = t.mock.fn(async (_folder: string, _path: string) => ({
    status: "unavailable" as const,
  }));
  const view = await bareLocal(t, {
    chooseFolder: dialog([read("site"), read("blog")]),
    addRepository,
  });
  await press(view, "Choose folder");
  await chooseConfig(view, "site/mokly.config.json");
  assert.equal(configPath(view), "site/mokly.config.json");

  await press(view, "Choose another folder");
  assert.equal(folder(view), "~/code/blog");
  assert.equal(configPath(view), "mokly.config.json");
  await press(view, "Open");
  assert.deepEqual(
    addRepository.mock.calls.map(({ arguments: args }) => args),
    [["/reader/code/blog", "mokly.config.json"]],
  );

  await act(async () => window.history.back());
  assert.equal(folder(view), "~/code/site");
  assert.equal(configPath(view), "site/mokly.config.json");
});

test("a step that an add from another page enters shows at its address on the router's entry", async (t) => {
  const { bridge } = localBridge({ repositories: async () => empty });
  localPage(t, "/workspace/project", bridge);
  const { addStepKey, pushAddStep } =
    await import("../../../local/add-history");
  const { localStore } = await import("../../../local/store");
  const store = localStore(bridge);
  // The router's push, which writes its own state over the new entry.
  pushAddStep(
    store,
    { kind: "not-repository", folder: "/reader/Downloads/site-main" },
    (path) => window.history.pushState({ id: "router-local" }, "", path),
  );
  const view = await mountLocal(true);
  assert.equal(heading(view), "Choose a folder in a Git repository");
  const key = addStepKey(window.location.pathname, window.location.search);
  assert.equal(
    key === undefined ? undefined : store.step(key)?.kind,
    "not-repository",
  );
  // The address names the step: leaving it and coming back shows it.
  await act(async () => {
    window.history.pushState(null, "", "/local/" + checkoutId);
    window.history.back();
  });
  assert.equal(heading(view), "Choose a folder in a Git repository");
});

test("a step's address from an earlier page load shows what the bare local address shows", async (t) => {
  const earlier = await bareLocal(t, {
    chooseFolder: dialog([
      { status: "not-repository", folder: "/reader/Downloads/one" },
    ]),
  });
  await press(earlier, "Choose folder");
  assert.equal(heading(earlier), "Choose a folder in a Git repository");
  const stepAddress = window.location.pathname + window.location.search;
  earlier.unmount();

  // The next page load has a new bridge, and so a new store.
  const { bridge } = localBridge({ repositories: async () => empty });
  localPage(t, stepAddress, bridge);
  const view = await mountLocal(true);
  assert.equal(heading(view), "Add a repository");
  assert.deepEqual(buttons(view), ["Choose folder", "Sign in"]);
});
