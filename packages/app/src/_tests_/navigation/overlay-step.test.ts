import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { test } from "node:test";

import { writeAddress } from "../../navigation/address";
import { currentNavigation } from "../../navigation/navigation-id";
import { gateTraversal } from "../../navigation/traversal";

const home = "/acme/web/branches/main/~/specs/home";
const pricing = "/acme/web/branches/main/~/specs/pricing";

let gated = false;
gateTraversal(() => gated);

/** The router opens a page on an entry with an ID of its own. */
function routes(id: string, href = home) {
  window.history.pushState({ id, moklyNavigation: id }, "", href);
}

/** The reader presses the browser's Back. */
async function pressBack() {
  const landed = new Promise((land) =>
    window.addEventListener("popstate", land, { once: true, capture: true }),
  );
  window.history.back();
  await landed;
}

/** The navigation of an entry after the overlay over it closes. */
async function closes(id: string, under: string, over: string) {
  routes(id, under);
  writeAddress(over, false, "follow");
  await pressBack();
  const { pathname, search } = window.location;
  assert.equal(pathname + search, under);
  assert.equal((window.history.state as { id: string }).id, id);
  return currentNavigation();
}

test("the entry under an overlay joins the navigation of the overlay's entry at the same place", async () => {
  const pairs = [
    [home, home + "?panel=share"],
    [
      home + "?view=changes",
      home + "?thread=x&settings=profile&search=a&tag=b",
    ],
    [home, home + "?viewport=both&scheme=light&panel=share"],
  ];
  for (const [under, over] of pairs)
    assert.equal(await closes("page", under, over), "follow", over);
});

test("the entry under an overlay keeps its navigation at another place", async () => {
  const branches = "/acme/web/branches";
  const pairs = [
    [home, pricing + "?panel=share"],
    [home, home + "?viewport=mobile"],
    [home, home + "?scheme=dark"],
    [home + "?commit=a", home + "?commit=b&panel=share"],
    [branches + "?branch=a", branches + "?branch=b&panel=share"],
    [branches + "?branch=a+b", branches + "?branch=c+d&panel=share"],
  ];
  for (const [under, over] of pairs)
    assert.equal(await closes("page", under, over), "page", over);
});

test("an address without a scheme shows the scheme of the system", async (t) => {
  t.mock.method(window, "matchMedia", () => ({ matches: true }));
  assert.equal(await closes("page", home, home + "?scheme=dark"), "follow");
  assert.equal(await closes("page", home, home + "?scheme=light"), "page");
});

test("an earlier form of an address names the same place", async () => {
  const under = "/acme/web/branches/main?catalogueScreen=specs/home";
  assert.equal(await closes("page", under, home + "?panel=share"), "follow");
});

test("a step of the router leaves the entry that it lands on as it is, and the next step joins from there", async () => {
  routes("first");
  writeAddress(home + "?panel=share", false);
  routes("second");
  await pressBack();
  assert.equal(currentNavigation(), "first");
  await pressBack();
  assert.equal(window.location.search, "");
  assert.equal(currentNavigation(), "first");
});

test("a step that a gate undoes joins nothing", async () => {
  routes("under");
  writeAddress(pricing + "?panel=share", false, "first");
  writeAddress(home + "?panel=share", false, "top");
  gated = true;
  await pressBack();
  gated = false;
  assert.equal(currentNavigation(), "first");
  await pressBack();
  assert.equal(currentNavigation(), "top");
});
