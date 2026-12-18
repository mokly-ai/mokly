import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";

import { writeLastCheckout } from "../../../navigation/last-opened";
import {
  checkoutId,
  localBridge,
  localSnapshot,
} from "../../local/local-fixture";
import { forget, seen } from "../../press-doubles";

import { bareLocal, buttons, empty, heading, press } from "./first-run-page";
import { localPage, mountLocal } from "./local-page";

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

test("a folder with no configuration asks to add one to Git in the picked folder", async (t) => {
  const view = await bareLocal(t, {
    chooseFolder: async () => ({
      status: "read",
      folder: "/reader/code/site/docs",
      repositoryFolder: "/reader/code/site",
      name: "site",
      configurations: [],
    }),
  });
  await press(view, "Choose folder");
  assert.equal(heading(view), "Add a Mokly configuration");
  assert.equal(
    view.getByText(/^Add mokly\.config\.json/).textContent,
    "Add mokly.config.json to Git in ~/code/site/docs, then try again.",
  );
  assert.deepEqual(buttons(view), ["Try again", "Choose another folder"]);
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
