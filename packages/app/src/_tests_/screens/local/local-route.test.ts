import "../../dom";

import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { StrictMode, createElement } from "react";

import type { HostState } from "../../../../../desktop/src/local-bridge";
import { api } from "../../../api/client";
import { checkoutId, localBridge } from "../../local/local-fixture";
import { localServe, setPageAddress } from "../../viewer/local-serve-fixture";
import { registerViewerModules } from "../../viewer/viewer-modules";

const local = "/local/0123456789abcdef";
const firstOrigin = "http://127.0.0.1:43127";
const nextOrigin = "http://127.0.0.1:43128";

function ready(url: string): HostState {
  return {
    state: "running",
    serve: { state: "ready", url },
    branch: "main",
    version: "0.31.2",
  };
}

function page(
  t: TestContext,
  pathname: string,
  bridge?: ReturnType<typeof localBridge>["bridge"],
) {
  setPageAddress(t, `https://app.example.test${pathname}`);
  window.moklyDesktop = bridge;
  t.after(() => delete window.moklyDesktop);
  const calls: string[] = [];
  const apiDouble: Middleware = {
    onRequest({ schemaPath }) {
      calls.push(schemaPath);
      assert.fail(`unexpected API request ${schemaPath}`);
    },
  };
  api.use(apiDouble);
  t.after(() => {
    api.eject(apiDouble);
    assert.deepEqual(calls, []);
  });
  const modules = registerViewerModules();
  t.after(() => modules.deregister());
}

async function mount(index = false) {
  const { default: Route } = index
    ? await import("../../../../app/local/index")
    : await import("../../../../app/local/[...rest]");
  const view = render(
    createElement(StrictMode, {
      children: createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(Route),
      }),
    }),
  );
  await act(async () => undefined);
  return view;
}

function assertNotFound(view: Awaited<ReturnType<typeof mount>>) {
  assert.equal(
    view.queryByRole("heading", { name: "Page not found" })?.textContent,
    "Page not found",
  );
}

test("the local catch-all shows not-found on the web", async (t) => {
  page(t, local);
  assertNotFound(await mount());
});

test("the bare local index shows not-found even in the desktop shell", async (t) => {
  page(t, "/local", localBridge().bridge);
  assertNotFound(await mount(true));
});

test("a descendant of a checkout shows not-found without reading the bridge", async (t) => {
  const repositories = t.mock.fn(async () => ({
    homeFolder: "/reader",
    repositories: [],
  }));
  page(t, `${local}/screens`, localBridge({ repositories }).bridge);
  assertNotFound(await mount());
  assert.equal(repositories.mock.callCount(), 0);
});

test("an unknown checkout shows not-found without opening a host", async (t) => {
  const open = t.mock.fn(async () => ready(firstOrigin));
  page(t, "/local/0000000000000000", localBridge({ open }).bridge);
  assertNotFound(await mount());
  assert.equal(open.mock.callCount(), 0);
});

test("a checkout that disappeared before open shows not-found", async (t) => {
  const open = t.mock.fn(async () => null);
  page(t, local, localBridge({ open }).bridge);
  assertNotFound(await mount());
  assert.equal(open.mock.callCount(), 1);
});

async function mountWithPanel(t: TestContext, panel: string) {
  page(t, `${local}?panel=${panel}`, localBridge().bridge);
  await import("../../../navigation/address");
  const replace = t.mock.method(window.history, "replaceState");
  await mount();
  return replace;
}

async function visitPanel(panel: string) {
  await act(async () => {
    window.history.pushState(
      window.history.state,
      "",
      `${local}?panel=${panel}`,
    );
  });
}

test("the local route keeps Repositories and Switcher without a correction", async (t) => {
  const replace = await mountWithPanel(t, "repositories");
  assert.equal(window.location.search, "?panel=repositories");
  assert.equal(replace.mock.callCount(), 0);

  await visitPanel("switcher");
  assert.equal(window.location.search, "?panel=switcher");
  assert.equal(replace.mock.callCount(), 0);
});

test("the local route corrects Projects, History, and Share by replacing the address", async (t) => {
  const replace = await mountWithPanel(t, "projects");
  assert.equal(window.location.search, "", "projects");
  assert.deepEqual(
    replace.mock.calls.map(({ arguments: args }) => args[2]),
    [local],
  );

  for (const panel of ["history", "share"]) {
    replace.mock.resetCalls();
    await visitPanel(panel);
    assert.equal(window.location.search, "", panel);
    assert.deepEqual(
      replace.mock.calls.map(({ arguments: args }) => args[2]),
      [local],
      panel,
    );
  }
});

test("the route opens once without an API read and mounts a new viewer for a new Serve origin", async (t) => {
  const open = t.mock.fn(async (_id: string): Promise<HostState> => ({
    state: "starting",
  }));
  const fixture = localBridge({ open });
  page(t, `${local}?viewport=wrong&from=review`, fixture.bridge);
  const requests = localServe(
    t,
    new Map([
      [firstOrigin, 11],
      [nextOrigin, 11],
    ]),
  );
  const view = await mount();
  assert.deepEqual(
    open.mock.calls.map(({ arguments: args }) => args),
    [["0123456789abcdef"]],
  );
  assert.equal(
    view.queryByRole("heading", { level: 1 })?.textContent,
    "My repository",
  );
  assert.equal(document.title, "My repository · Mokly");
  assert.equal(
    view
      .getByRole("main")
      .parentElement?.classList.contains("fo-viewer-screen"),
    true,
  );
  assert.equal(window.location.search, "?from=review");
  assert.equal(requests.length, 0);

  await act(async () =>
    fixture.emit(checkoutId, ready("http://127.0.0.1:43127/path")),
  );
  assert.equal(requests.length, 0);
  await act(async () => fixture.emit(checkoutId, ready(firstOrigin)));
  const firstShell = view.container.querySelector("[data-mokly-shell]");
  assert.ok(firstShell);
  await act(async () => fixture.emit(checkoutId, ready(nextOrigin)));
  const nextShell = view.container.querySelector("[data-mokly-shell]");
  assert.ok(nextShell);
  assert.notEqual(nextShell, firstShell);
  assert.deepEqual(
    requests
      .filter(({ url }) => url.endsWith("/index.json"))
      .map(({ url }) => url),
    [
      "http://127.0.0.1:43127/mokly-viewer/index.json",
      "http://127.0.0.1:43128/mokly-viewer/index.json",
    ],
  );
  assert.equal(open.mock.callCount(), 1);
});

test("a version failure stays with its origin until Serve reports another origin", async (t) => {
  const fixture = localBridge();
  page(t, local, fixture.bridge);
  const reload = t.mock.method(window.location, "reload", () => undefined);
  const requests = localServe(
    t,
    new Map([
      [firstOrigin, 10],
      [nextOrigin, 11],
    ]),
  );
  const view = await mount();
  await act(async () => fixture.emit(checkoutId, ready(firstOrigin)));
  assert.equal(
    view.queryByRole("button", { name: "Reload" })?.textContent?.trim(),
    "Reload",
  );
  await act(async () =>
    fireEvent.click(view.getByRole("button", { name: "Reload" })),
  );
  assert.equal(reload.mock.callCount(), 1);

  await act(async () => fixture.emit(checkoutId, { state: "stopped" }));
  assert.equal(view.queryByRole("button", { name: "Reload" }), null);
  await act(async () => fixture.emit(checkoutId, ready(firstOrigin)));
  assert.equal(
    view.queryByRole("button", { name: "Reload" })?.textContent?.trim(),
    "Reload",
  );
  assert.equal(
    requests.filter(
      ({ url }) => url === "http://127.0.0.1:43127/mokly-viewer/index.json",
    ).length,
    1,
  );

  await act(async () => fixture.emit(checkoutId, ready(nextOrigin)));
  assert.equal(view.queryByRole("button", { name: "Reload" }), null);
  assert.ok(view.container.querySelector("[data-mokly-shell]"));
});
