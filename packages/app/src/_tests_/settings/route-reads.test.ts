import "../dom";
import "../app-page";
import "../tab-history";

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../api/client";
import type { Workspace } from "../../api/types";
import { writeAddress } from "../../navigation/address";
import { settingsPath } from "../../navigation/paths";
import { recordedPage, recordOpening } from "../../settings/billing-return";
import type { SurfaceId } from "../../settings/panes";
import { apiFailure } from "../api-responses";
import { forget, seen } from "../press-doubles";
import { project } from "../screens/app-route-fixture";
import { session } from "../session/fixture";

/*
 * What a durable settings route does with each read that it makes: the
 * session, the scope and, on a wide surface, the reader's home. A failed read
 * says so once, with a retry that repeats it, and an answer or a way out moves
 * only the visit that it is for.
 */

const acme = {
  id: project.workspaceId,
  slug: "acme",
  name: "Acme",
  plan: "team",
  role: "owner",
  githubInstallationState: "connected",
} as Workspace;
const billing = settingsPath({ pane: "billing", workspaceSlug: "acme" });
const viewer = "/acme/web/branches/main?tag=new";
const wide = 1280;
const narrow = 390;
const home = "projects";

type Read = "session" | "workspaces" | "by-slug" | "projects";

function resize(width: number) {
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: width,
  });
  act(() => void window.dispatchEvent(new Event("resize")));
}

/** The API of an owner. A read can fail or wait, and `reads` lists each one. */
function backend(t: TestContext) {
  const reads: Read[] = [];
  const failing = new Set<Read>();
  const held = new Map<Read, PromiseWithResolvers<void>>();
  const page = (item: unknown) =>
    Response.json({ items: [item], nextCursor: null });
  const answers = new Map<string, [Read, () => Response]>([
    ["/v1/session", ["session", () => Response.json(session(true))]],
    ["/v1/workspaces", ["workspaces", () => page(acme)]],
    [
      "/v1/workspaces/by-slug/{workspaceSlug}",
      ["by-slug", () => Response.json(acme)],
    ],
    [
      "/v1/workspaces/{workspaceId}/projects",
      ["projects", () => page(project)],
    ],
  ]);
  const http: Middleware = {
    async onRequest({ schemaPath }) {
      const known = answers.get(schemaPath);
      if (!known) return new Promise<Response>(() => undefined);
      const [read, answer] = known;
      reads.push(read);
      // An endless loop of reads stops here, so a test can count them.
      if (reads.filter((made) => made === read).length > 9)
        return new Promise<Response>(() => undefined);
      await held.get(read)?.promise;
      if (!failing.has(read)) return answer();
      const { status, body } = apiFailure("unavailable");
      return new Response(body, { status });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  return {
    reads,
    failing,
    /** Hold a read until the test lets it go. */
    hold: (read: Read) => {
      const gate = Promise.withResolvers<void>();
      held.set(read, gate);
      return () => {
        held.delete(read);
        gate.resolve();
      };
    },
  };
}

const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 30; turn += 1)
      await new Promise((done) => setTimeout(done));
  });

async function openRoute(address: string, pane: SurfaceId = "billing") {
  const { SettingsRoute } = await import("../../settings/layer-screen");
  const { SessionProvider } = await import("../../session/context");
  const { DirtyProvider } = await import("../../settings/dirty");
  window.history.replaceState({ id: "entry" }, "", address);
  const route = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionProvider, {
        children: createElement(DirtyProvider, {
          children: createElement(SettingsRoute, {
            pane,
            workspaceSlug: "acme",
          }),
        }),
      }),
    }),
  );
  await settle();
  return route;
}

const address = () => window.location.pathname + window.location.search;
const failures = () => screen.queryAllByText("Settings couldn’t load");

/** Press the retry of the one failure on screen. */
async function tryAgain() {
  assert.equal(failures().length, 1);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await settle();
}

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

/** Billing opened over the viewer page and handed over to its narrow route. */
async function widenedWait(t: TestContext) {
  const { hold } = backend(t);
  const release = hold("workspaces");
  const { pathname, search } = new URL(viewer, window.location.href);
  window.history.pushState({ id: "entry" }, "", viewer);
  writeAddress(viewer + "&settings=billing", false);
  recordOpening(
    session(true).user.id,
    acme.id,
    recordedPage(pathname, search, undefined),
    "entry",
    Date.now(),
  );
  resize(wide);
  await openRoute(billing);
  return release;
}

test("Close in a widened wait goes back to the page that Billing opened over", async (t) => {
  const release = await widenedWait(t);
  fireEvent.click(screen.getByTestId("close-settings"));
  await settle();
  // The scope can answer while the router still draws the route.
  release();
  await settle();
  assert.equal(address(), viewer);
  assert.deepEqual(seen.replaced, []);
});

test("a pane pressed in a widened wait opens over the page that Billing opened over", async (t) => {
  await widenedWait(t);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  await settle();
  assert.equal(address(), viewer);
  // The router writes the entry that it landed on once it shows the page.
  act(() => window.history.replaceState({ id: "entry" }, "", viewer));
  assert.equal(address(), viewer + "&settings=members");
  assert.deepEqual(seen.replaced, []);
  window.history.back();
  await settle();
  assert.equal(address(), viewer);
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

test("a step forward before the page shows keeps the pressed pane from opening, and the route hands over", async (t) => {
  const release = await widenedWait(t);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  await settle();
  window.history.forward();
  await settle();
  act(() => window.history.replaceState({ id: "entry" }, "", billing));
  assert.equal(address(), billing);
  release();
  await settle();
  assert.deepEqual(seen.replaced, [viewer + "&settings=billing"]);
});

test("the ways out of a wait for a typed address stay as they are", async (t) => {
  const { hold } = backend(t);
  hold("workspaces");
  resize(wide);
  await openRoute(billing);
  fireEvent.click(screen.getByRole("link", { name: "Members" }));
  fireEvent.click(screen.getByTestId("close-settings"));
  assert.deepEqual(seen.replaced, [
    settingsPath({ pane: "members", workspaceSlug: "acme" }),
    "/dashboard",
  ]);
});
