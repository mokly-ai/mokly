import "../dom";
import "../app-page";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";

import { writeAddress } from "../../navigation/address";
import {
  claimNavigation,
  currentNavigation,
} from "../../navigation/navigation-id";
import { holdRouterPath } from "../../navigation/router-path";
import { usePanelAddress } from "../../screens/viewer/panel-address";
import { useDraftGuard } from "../../viewer/comments/discard";
import { readViewerState } from "../../viewer/selection";

/** The router opens an address on a new entry, with a state of its own. */
function routes(href: string) {
  window.history.pushState({ id: href }, "", href);
  return currentNavigation();
}

const main = "/acme/web/branches/main";

test("each entry that the router opens is a navigation of its own, and a replaced entry and an overlay keep the one that opened the page", () => {
  const first = routes(main);
  const second = routes(main);
  assert.ok(first && second);
  assert.notEqual(first, second);

  window.history.replaceState({ id: "router" }, "", main + "?view=all");
  assert.equal(currentNavigation(), second);
  writeAddress(main + "?panel=share", false);
  assert.equal(currentNavigation(), second);
  assert.equal((window.history.state as { id: string }).id, "router");
});

test("the entry of a claimed address belongs to the claim, however the router writes the address", () => {
  const pairs = [
    [main + "/~/specs/home?scheme=dark&commit=abc", null],
    [
      "/acme/web/branches/fix%23%2B1/a%25b",
      "/acme/web/branches/fix%23+1/a%25b",
    ],
    [
      main + "/~/specs/home?commit=abc&scheme=dark",
      "/acme/web/branches/main/%7E/specs/home?scheme=dark&commit=abc",
    ],
    [
      "/acme/web/pull-requests/8?commit=abc&catalogueScreen=specs%2Fhome",
      "/acme/web/pull-requests/8/~/specs/home?commit=abc",
    ],
  ] as const;
  for (const [claimed, written] of pairs) {
    claimNavigation(claimed, "claim " + claimed);
    assert.equal(routes(written ?? claimed), "claim " + claimed);
    assert.notEqual(routes(claimed), "claim " + claimed, "a claim is for once");
  }
});

test("a claim holds for a branch whose characters the router writes without their escapes", (t) => {
  const parts = ["fix#12", "a%41b", "~", "specs", "home"];
  t.after(holdRouterPath(["acme", "web", "branches"], parts));
  const exact = "/acme/web/branches/fix%2312/a%2541b/~/specs/home?commit=abc";
  claimNavigation(exact, "follow");
  assert.equal(
    routes("/acme/web/branches/" + parts.join("/") + "?commit=abc"),
    "follow",
  );
  assert.equal(window.location.pathname + window.location.search, exact);
});

test("a change that the draft question holds claims its address only as the reader lets it go on", () => {
  let held: (() => void) | undefined;
  const router = { push: (href: string) => void routes(href) };
  const { result } = renderHook(() => useDraftGuard(router));
  const guard = result.current;
  guard.ask((change) => {
    held = change;
  });
  guard.follow(main + "?commit=held", "follow");
  assert.notEqual(routes(main + "?commit=held"), "follow");
  held?.();
  assert.equal(currentNavigation(), "follow");

  const write = (_next: unknown, _push: boolean, navigation?: string) =>
    writeAddress(main, true, navigation);
  const go = guard.screenGo(write, "specs/home");
  go({ selection: { screen: "specs/pricing" } }, false, "follow in place");
  held?.();
  assert.equal(currentNavigation(), "follow in place");
});

test("another address leaves a claim, and one entry for several claims takes the newest and ends the earlier ones", () => {
  claimNavigation(main + "?commit=a", "one");
  claimNavigation(main + "?commit=b", "two");
  claimNavigation(main + "?commit=c", "three");
  assert.notEqual(routes(main + "?commit=other"), "one");
  assert.equal(routes(main + "?commit=b"), "two");
  assert.notEqual(routes(main + "?commit=a"), "one");
  assert.equal(routes(main + "?commit=c"), "three");
});

test("a write of the viewer that shows another place is a navigation of its own, and any other write is not", () => {
  const defaults = { scheme: "light", account: true } as const;
  const { state } = readViewerState({}, defaults);
  const { selection } = state;
  const opened = routes(main);
  const { result } = renderHook(() =>
    usePanelAddress({
      pathname: main,
      search: "",
      defaults,
      state,
      panel: undefined,
      closeMenus: () => undefined,
    }),
  );
  const { go, openPanel } = result.current;
  openPanel("share");
  go({ selection: { ...selection, search: "price" } }, false);
  assert.equal(currentNavigation(), opened);

  const moves = [
    { screen: "specs/home" },
    { viewport: "mobile" },
    { scheme: "dark" },
  ] as const;
  go({ selection: { ...selection, search: "" } }, false, "follow");
  assert.equal(currentNavigation(), "follow");
  let last = currentNavigation();
  for (const move of moves) {
    go({ selection: { ...selection, ...move } }, false);
    assert.notEqual(currentNavigation(), last);
    last = currentNavigation();
  }
});
