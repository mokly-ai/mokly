import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { fireEvent, screen } from "@testing-library/react";

import { settingsPath } from "../../navigation/paths";
import { forget, seen } from "../press-doubles";

import {
  address,
  backend,
  billing,
  failures,
  home,
  narrow,
  openRoute,
  resize,
  settle,
  tryAgain,
  viewer,
  wide,
} from "./route-fixture";

/*
 * What a durable settings route does with each read that it makes: the
 * session, the scope and, on a wide surface, the reader's home. A failed read
 * says so once, with a retry that repeats it, and an answer or a way out moves
 * only the visit that it is for.
 */
beforeEach(() => {
  forget();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

test("a wide route reads each thing once and hands over once", async (t) => {
  resize(wide);
  const { reads } = backend(t);
  await openRoute(billing);
  assert.deepEqual(reads, ["session", "workspaces", "by-slug", home]);
  assert.deepEqual(seen.replaced, ["/acme/web?settings=billing"]);
});

test("a home read that answers after the window narrowed moves nobody", async (t) => {
  resize(wide);
  const { hold, reads } = backend(t);
  const release = hold(home);
  await openRoute(billing + "?checkout=cancelled");
  assert.equal(reads.at(-1), home);
  resize(narrow);
  forget();
  release();
  await settle();
  assert.deepEqual(seen.replaced, []);

  // The compact pane took the landing off the address, so it stays off.
  assert.equal(window.location.search, "");
  resize(wide);
  await settle();
  assert.deepEqual(seen.replaced, ["/acme/web?settings=billing"]);
});

for (const [read, width] of [
  ["session", wide],
  ["session", narrow],
  ["workspaces", wide],
  ["workspaces", narrow],
  [home, wide],
] as const)
  test(`a failed read of ${read} at ${width}px says so once and is read again only on Try again`, async (t) => {
    resize(width);
    const { failing, reads } = backend(t);
    failing.add(read);
    await openRoute(billing);
    const count = () => reads.filter((made) => made === read).length;
    assert.equal(count(), 1);
    failing.clear();
    await tryAgain();
    assert.equal(count(), 2);
    assert.equal(failures().length, 0);
    assert.deepEqual(
      seen.replaced,
      width === wide ? ["/acme/web?settings=billing"] : [],
    );
  });

test("a home read that answers after another pane was pressed moves nobody", async (t) => {
  const { hold } = backend(t);
  const release = hold(home);
  resize(wide);
  await openRoute(billing);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  release();
  await settle();
  assert.deepEqual(seen.replaced, [
    settingsPath({ pane: "members", workspaceSlug: "acme" }),
  ]);
});

test("a home read that answers after a step back moves nobody", async (t) => {
  const { hold } = backend(t);
  const release = hold(home);
  resize(wide);
  window.history.pushState({ id: "page" }, "", viewer);
  window.history.pushState({ id: "entry" }, "", billing);
  await openRoute(billing);
  window.history.back();
  await settle();
  release();
  await settle();
  assert.equal(address(), viewer);
  assert.deepEqual(seen.replaced, []);
});

test("a home read that fails after the window narrowed shows nobody a failure", async (t) => {
  resize(wide);
  const { failing, hold } = backend(t);
  failing.add(home);
  const release = hold(home);
  await openRoute(billing);
  resize(narrow);
  release();
  await settle();
  assert.equal(failures().length, 0);
  resize(wide);
  assert.equal(failures().length, 0);
});
