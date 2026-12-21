import assert from "node:assert/strict";
import test from "node:test";

import type { App } from "electron";

import {
  installLifecycle,
  singleInstance,
  startDesktop,
} from "../lifecycle.js";
import { DESKTOP_ORIGIN } from "../origin.js";

import { deferred, lifecycleFixture, settled } from "./lifecycle-fixture.js";

const dashboard = DESKTOP_ORIGIN + "/dashboard";

const address = `mokly://auth/desktop/callback?code=${"a".repeat(64)}`;
const callback = `${DESKTOP_ORIGIN}/auth/desktop/callback?code=${"a".repeat(64)}`;

test(`desktop: a handoff can replace the initial dashboard without quitting the app`, async () => {
  const fixture = lifecycleFixture();
  const initial = deferred();
  fixture.decorate((contents) => {
    contents.loadingResult = (url) =>
      url === dashboard ? initial.promise : Promise.resolve();
  });
  startDesktop(fixture.dependencies);
  fixture.ready.resolve();
  await settled();
  fixture.app.emit("open-url", { preventDefault: () => {} }, address);
  initial.reject(
    Object.assign(new Error("superseded"), { code: "ERR_ABORTED" }),
  );
  await settled();
  assert.deepEqual(fixture.windows[0].page.urls, [
    dashboard,
    "about:blank",
    callback,
  ]);
  // Back cannot return to the blank reset page or the dashboard before it.
  assert.equal(fixture.windows[0].page.clears, 1);
  assert.equal(fixture.quits(), 0);
});

test(`desktop: startup and second-instance handoffs load only their callback`, async () => {
  const fixture = lifecycleFixture();
  startDesktop(fixture.dependencies);
  fixture.app.emit("open-url", { preventDefault: () => {} }, address);
  fixture.ready.resolve();
  await settled();
  assert.deepEqual(fixture.windows[0].page.urls, ["about:blank", callback]);
  fixture.windows[0].page.emit("did-navigate", {}, callback);
  fixture.windows[0].page.emit("did-navigate", {}, dashboard);
  fixture.windows[0].window.close();
  const next = address.replace(/a{64}/, "b".repeat(64));
  fixture.app.emit("second-instance", {}, ["binary", next]);
  await settled();
  assert.deepEqual(fixture.windows[1].page.urls, [
    "about:blank",
    callback.replace(/a{64}/, "b".repeat(64)),
  ]);
});

test(`desktop: OS reopen and child-frame events cannot interrupt an active handoff`, async () => {
  const fixture = lifecycleFixture();
  startDesktop(fixture.dependencies);
  fixture.ready.resolve();
  await settled();
  fixture.app.emit("open-url", { preventDefault: () => {} }, address);
  fixture.app.emit("activate");
  fixture.app.emit("second-instance", {}, [address]);
  const next = address.replace(/a{64}/, "c".repeat(64));
  fixture.windows[0].page.emit(
    "did-navigate-in-page",
    {},
    "https://catalogue.example/other",
    false,
  );
  fixture.app.emit("second-instance", {}, [next]);
  await settled();
  assert.deepEqual(fixture.windows[0].page.urls, [
    dashboard,
    "about:blank",
    callback,
  ]);
  assert.equal(fixture.quits(), 0);
});

test(`desktop: one pending handoff blocks another code until navigation leaves its landing`, async () => {
  const fixture = lifecycleFixture();
  fixture.dependencies.arguments = [address];
  startDesktop(fixture.dependencies);
  fixture.ready.resolve();
  await settled();
  const window = fixture.windows[0].page;
  const next = address.replace(/a{64}/, "b".repeat(64));
  fixture.app.emit("second-instance", {}, [next]);
  assert.deepEqual(window.urls, ["about:blank", callback]);
  window.emit("did-navigate", {}, callback);
  window.emit("did-navigate-in-page", {}, callback.split("?")[0], true);
  fixture.app.emit("second-instance", {}, [next]);
  assert.deepEqual(window.urls, ["about:blank", callback]);
  window.emit("did-navigate-in-page", {}, dashboard, true);
  fixture.app.emit("second-instance", {}, [next]);
  await settled();
  assert.deepEqual(window.urls, [
    "about:blank",
    callback,
    "about:blank",
    callback.replace(/a{64}/, "b".repeat(64)),
  ]);
});

for (const event of ["activate", "second-instance"]) {
  test(`macOS ${event} loads a closed window and preserves an existing page`, async () => {
    const fixture = lifecycleFixture();
    startDesktop(fixture.dependencies);
    fixture.ready.resolve();
    await settled();
    fixture.windows[0].window.close();
    fixture.app.emit("window-all-closed");
    assert.equal(fixture.quits(), 0);
    if (event === "activate") fixture.app.emit(event);
    else fixture.app.emit(event, {}, ["binary"]);
    await settled();
    assert.equal(fixture.windows.length, 2);
    const reopened = fixture.windows[1];
    assert.deepEqual(reopened.page.urls, [dashboard]);
    reopened.window.minimized = true;
    if (event === "activate") fixture.app.emit(event);
    else fixture.app.emit(event, {}, ["binary"]);
    assert.equal(reopened.window.restores, 1);
    assert.deepEqual(reopened.page.urls, [dashboard]);
  });
}

test("initialization failures stay fatal and stop before creating a window", async () => {
  const fixture = lifecycleFixture();
  fixture.prepare(() => {
    throw new Error("configuration failed");
  });
  startDesktop(fixture.dependencies);
  fixture.ready.resolve();
  await settled();
  assert.equal(fixture.quits(), 1);
  assert.equal(fixture.windows.length, 0);
  assert.equal(fixture.errors.length, 1);
});

test("a window with the last launch's tabs loads no dashboard", async () => {
  const fixture = lifecycleFixture();
  fixture.restore([DESKTOP_ORIGIN + "/acme", DESKTOP_ORIGIN + "/settings"]);
  startDesktop(fixture.dependencies);
  fixture.ready.resolve();
  await settled();
  assert.deepEqual(
    fixture.windows[0].views.map((view) => view.webContents.urls),
    [[DESKTOP_ORIGIN + "/acme"], [DESKTOP_ORIGIN + "/settings"]],
  );
});

test("a handoff loads in the active tab, and only that tab's navigation moves it on", async () => {
  const fixture = lifecycleFixture();
  startDesktop(fixture.dependencies);
  fixture.ready.resolve();
  await settled();
  const { tabs, views, page } = fixture.windows[0];
  const other = tabs.open(DESKTOP_ORIGIN + "/settings");
  tabs.select(views[0].webContents.id);
  fixture.app.emit("open-url", { preventDefault: () => {} }, address);
  await settled();
  assert.deepEqual(page.urls, [dashboard, "about:blank", callback]);
  assert.deepEqual(views[1].webContents.urls, [DESKTOP_ORIGIN + "/settings"]);
  page.emit("did-navigate", {}, callback);
  // Another tab that leaves its page does not end the exchange.
  (other.view.webContents as typeof page).emit("did-navigate", {}, dashboard);
  const next = address.replace(/a{64}/, "b".repeat(64));
  fixture.app.emit("second-instance", {}, [next]);
  await settled();
  assert.deepEqual(page.urls, [dashboard, "about:blank", callback]);
  page.emit("did-navigate", {}, dashboard);
  fixture.app.emit("second-instance", {}, [next]);
  await settled();
  assert.equal(page.urls.length, 5);
});

test("single instance rejects a second process and delivers OS events to the running app", () => {
  let quits = 0;
  const events = new Map<string, (...args: unknown[]) => void>();
  const application = {
    requestSingleInstanceLock: () => false,
    quit: () => {
      quits++;
    },
    on: (name: string, handler: (...args: unknown[]) => void) => {
      events.set(name, handler);
    },
  } as unknown as Pick<App, "requestSingleInstanceLock" | "quit" | "on">;
  assert.equal(
    singleInstance(application, () => false, assert.fail),
    false,
  );
  assert.equal(quits, 1);
  application.requestSingleInstanceLock = () => true;
  const received: string[] = [];
  let focuses = 0;
  let prevented = 0;
  assert.equal(
    singleInstance(
      application,
      (url) => {
        received.push(url);
        return true;
      },
      () => {
        focuses++;
      },
    ),
    true,
  );
  events.get("open-url")!(
    {
      preventDefault: () => {
        prevented++;
      },
    },
    "mokly://address",
  );
  events.get("second-instance")!({}, ["binary", "mokly://second"]);
  assert.equal(prevented, 1);
  assert.equal(focuses, 1);
  assert.deepEqual(received, ["mokly://address", "binary", "mokly://second"]);
  let opens = 0;
  installLifecycle(application, "darwin", () => {
    opens++;
  });
  events.get("window-all-closed")!();
  assert.equal(quits, 1);
  events.get("activate")!();
  assert.equal(opens, 1);
  installLifecycle(application, "linux", () => {});
  events.get("window-all-closed")!();
  assert.equal(quits, 2);
});
