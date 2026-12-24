import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import type * as AddressModule from "../../navigation/address";
import { holdRouterPath } from "../../navigation/router-path";

/** The addresses that reached the browser, in order. */
const writes: unknown[] = [];
const write = (_state: unknown, _title: string, url?: string | URL | null) => {
  writes.push(url);
};

let address: typeof AddressModule;
let saved: PropertyDescriptor | undefined;

before(async () => {
  saved = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { pathname: "/acme/site", href: "https://app.example.com/" },
      history: {
        state: null,
        pushState: write,
        replaceState: write,
        go: write,
      },
      addEventListener: () => undefined,
    },
  });
  address = await import("../../navigation/address");
});

after(() => {
  if (saved) Object.defineProperty(globalThis, "window", saved);
  else Reflect.deleteProperty(globalThis, "window");
});

/** What the browser gets when the router pushes and replaces `url`. */
function routed(url: string): unknown[] {
  writes.length = 0;
  window.history.pushState(null, "", url);
  window.history.replaceState(null, "", url);
  return [...writes];
}

test("the router's address of a branch gets the escapes of its name", () => {
  for (const [parts, exact] of [
    [["fix", "%41"], "fix/%2541"],
    [["feat", "(b)#1"], "feat/%28b%29%231"],
    [["fix#12", "~", "app", "home"], "fix%2312/~/app/home"],
    [["%2e%2e", "%2e%2e", "dashboard"], "%252e%252e/%252e%252e/dashboard"],
  ] as const) {
    const release = holdRouterPath(["acme@x", "site", "branches"], parts);
    for (const workspace of ["acme@x", "acme%40x"]) {
      const branches = `/${workspace}/site/branches/`;
      for (const query of ["", "?view=all"]) {
        const whole = branches + exact + query;
        const written = branches + parts.join("/") + query;
        assert.deepEqual(routed(written), [whole, whole]);
        assert.deepEqual(routed(whole), [whole, whole]);
      }
    }
    release();
    const written = "/acme@x/site/branches/" + parts.join("/");
    assert.deepEqual(routed(written), [written, written]);
  }
});

test("another address keeps its text while a branch is held", () => {
  const release = holdRouterPath(["acme", "site", "branches"], ["fix#1"]);
  for (const other of [
    "/acme/site/branches/fix#12",
    "/acme/site/branches/fix",
    "/acme/other/branches/fix#1",
    "/acme/site",
    "?view=all",
    "",
  ])
    assert.deepEqual(routed(other), [other, other]);
  release();
});

test("the router gets the marker as its routes spell it", () => {
  const opened: string[] = [];
  const router = { replace: (href: string) => opened.push(href) };
  address.replaceAddress(router, "/acme/site/%7E/home?note=/%7E");
  assert.deepEqual(opened, ["/acme/site/~/home?note=/%7E"]);
});
