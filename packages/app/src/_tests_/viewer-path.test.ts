import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import { branchPath, referencePath } from "../navigation/paths";
import { readQuery } from "../navigation/query";
import { validateReturnTo } from "../navigation/return-to";
import {
  pagePath,
  routedBranch,
  viewerPage,
  viewerPageHref,
} from "../navigation/viewer-path";
import {
  referenceResolutionHref,
  startedHref,
} from "../viewer/carried-address";
import { readViewerState, viewerHref } from "../viewer/selection";

const cases = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, "../../../../fixtures/branch-addresses.json"),
    "utf8",
  ),
) as { branch: string; address: string; screen: string }[];

const defaults = { scheme: "light", publication: true } as const;

/** What the viewer reads from one address. */
function read(href: string) {
  const { pathname, search } = new URL(href, "https://app.example.com");
  const page = viewerPage(pathname, search);
  const { state, corrected } = readViewerState(readQuery(page.query), defaults);
  return { pathname, search, page, state, corrected };
}

/** The address that the viewer writes for what it reads from `href`. */
function written(href: string): string {
  const { pathname, search, state } = read(href);
  return viewerHref(pathname, state, defaults, search);
}

test("a branch and its screen have the address that the server's links give them", () => {
  for (const { branch, address, screen } of cases) {
    assert.equal(branchPath("acme", "web", branch), address);
    const added = viewerPageHref(
      address +
        (address.includes("?") ? "&" : "?") +
        "catalogueScreen=app%2FHome_1",
    );
    assert.equal(added, screen);
    assert.equal(validateReturnTo(screen), screen);
  }
});

test("an address names the same branch and screen after a browser reads it", () => {
  for (const { branch, screen } of cases) {
    const { page, state, corrected, pathname } = read(screen);
    assert.equal(state.selection.screen, "app/Home_1", branch);
    assert.equal(corrected || page.moved, false, branch);
    assert.equal(written(screen), screen);
    const parts = pathname.split("/").slice(4).map(decodeURIComponent);
    assert.equal(
      page.holdsScreen
        ? routedBranch(parts)
        : new URLSearchParams(page.query).get("branch"),
      branch,
    );
  }
});

test("a branch ends at the same part for the route and for the address", () => {
  for (const [tail, branch, page] of [
    ["design/%73creens/start", "design", "/branches/design"],
    ["design/%2573creens", "design/%73creens", "/branches"],
  ]) {
    assert.equal(routedBranch(tail.split("/").map(decodeURIComponent)), branch);
    const read = viewerPage("/acme/web/branches/" + tail);
    assert.equal(read.path, "/acme/web" + page);
    assert.equal(
      new URLSearchParams(read.query).get("branch"),
      page === "/branches" ? branch : null,
    );
  }
});

test("an earlier query address moves to its path and keeps every other key", () => {
  const commit = "a".repeat(40);
  const earlier =
    `/acme/web/branches?branch=release%2F1.2&commit=${commit}` +
    "&view=changes&catalogueScreen=app%2Fhome&handoff=one%26two&settings=account";
  assert.equal(read(earlier).page.moved, true);
  const now = written(earlier);
  assert.equal(
    now,
    `/acme/web/branches/release/1.2/screens/app/home?commit=${commit}` +
      "&view=changes&handoff=one%26two&settings=account",
  );
  assert.equal(read(now).page.moved, false);
  for (const page of ["/acme/web", "/acme/web/pull-requests/4"]) {
    const href = `${page}?catalogueScreen=app%2Fhome`;
    assert.equal(read(href).page.moved, true);
    assert.equal(written(href), `${page}/screens/app/home`);
  }
});

test("the path wins over the query, and no form is moved twice", () => {
  for (const [href, expected] of [
    ["/acme/web/screens/a?catalogueScreen=b", "/acme/web/screens/a"],
    ["/acme/web/branches/a?branch=b", "/acme/web/branches/a"],
    ["/acme/web/branches/a/screens", "/acme/web/branches/a"],
    ["/acme/web/branches/a/screens/b.c", "/acme/web/branches/a"],
    ["/acme/web/screens", "/acme/web"],
    ["/acme/web/pull-requests/4/screens", "/acme/web/pull-requests/4"],
    [
      "/acme/web/branches/a%23b/screens/c",
      "/acme/web/branches?branch=a%23b&catalogueScreen=c",
    ],
    ["/acme/web?catalogueScreen=a..b", "/acme/web"],
    ["/acme/web?catalogueScreen=a&catalogueScreen=b", "/acme/web"],
  ]) {
    const { page, corrected } = read(href);
    assert.equal(page.moved || corrected, true, href);
    assert.equal(written(href), expected);
    const after = read(expected);
    assert.equal(after.page.moved || after.corrected, false, expected);
  }
});

test("a publication and a build keep the screen in the query", () => {
  for (const page of ["/acme/web/publications/p1", "/acme/web/builds/b1"]) {
    const href = `${page}?catalogueScreen=app%2Fhome`;
    assert.equal(read(href).page.moved, false);
    assert.equal(written(href), href);
  }
});

test("the page of an address is the same on each of its screens", () => {
  for (const page of [
    "/acme/web",
    "/acme/web/branches/release/1.2",
    "/acme/web/pull-requests/4",
    "/projects/0198a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b/branches/main",
  ]) {
    assert.equal(pagePath(page), page);
    assert.equal(pagePath(page + "/screens/app/home"), page);
  }
  for (const other of ["/settings/account", "/acme/-/settings", "/acme", "/"])
    assert.equal(pagePath(other), other);
});

test("a publication's screen moves into the path of its reference", () => {
  const search = "?catalogueScreen=app%2Fhome&handoff=one%26two&view=changes";
  const commit = "b".repeat(40);
  const target = (name: string) =>
    referencePath("acme", "web", { kind: "branch", name }, commit);
  const { state } = readViewerState(readQuery(search), defaults);
  const moved = (name: string, corrected: boolean) =>
    referenceResolutionHref(target(name), search, state, defaults, corrected);
  const expected =
    `/acme/web/branches/topic/screens/app/home?commit=${commit}` +
    "&handoff=one%26two&view=changes";
  assert.equal(
    referenceResolutionHref(
      target("topic"),
      "?view=bad&catalogueScreen=start&handoff=x?y&settings=account",
      readViewerState({ view: "bad", catalogueScreen: "start" }, defaults)
        .state,
      defaults,
      true,
    ),
    `/acme/web/branches/topic/screens/start?commit=${commit}` +
      "&handoff=x%3Fy&settings=account",
  );
  assert.equal(moved("topic", false), expected);
  assert.equal(moved("topic", true), expected);
  assert.equal(
    moved("a#b", false),
    `/acme/web/branches?branch=a%23b&commit=${commit}&` + search.slice(1),
  );
});

test("a start shows the screen of either address form on the new branch", () => {
  const target = branchPath("acme", "web", "cal/new");
  const expected = "/acme/web/branches/cal/new/screens/app/home?view=changes";
  assert.equal(
    startedHref(
      target,
      "/acme/web/screens/app/home",
      "?view=changes&panel=share",
    ),
    expected,
  );
  assert.equal(
    startedHref(
      target,
      "/acme/web/branches",
      "?branch=a%23b&view=changes&catalogueScreen=app%2Fhome",
    ),
    expected,
  );
});
