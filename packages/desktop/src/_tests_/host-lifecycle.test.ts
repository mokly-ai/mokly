import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import { safeDiagnostic } from "../diagnostics.js";
import { wireLocalWindow } from "../local-window.js";

import { firstId, hostFixture, secondId } from "./host-double.js";

const unexpectedWarning = (error: unknown) => assert.fail(String(error));

test("retry sends distinct start-serve requests for failed and stopped serve", async (context) => {
  const { hosts, children, warnings } = hostFixture(context);
  await hosts.open(firstId);
  const child = children[0];
  child.hello();
  await hosts.retry(firstId);
  child.line({
    type: "serve",
    state: "failed",
    retryInSeconds: 2,
    message: "config failure",
  });
  assert.deepEqual(await hosts.retry(firstId), {
    state: "running",
    version: "0.31.2",
    branch: null,
    serve: { state: "failed", retryInSeconds: 2, message: "config failure" },
  });
  child.line({
    type: "answer",
    id: "1",
    result: null,
    error: { code: "invalid-request", message: "/private/message" },
  });
  child.line({ type: "serve", state: "stopped", retryInSeconds: 1 });
  await hosts.retry(firstId);
  child.line({
    type: "answer",
    id: "2",
    result: null,
    error: { code: "unknown-request", message: "/private/message" },
  });
  assert.equal(
    child.requests,
    '{"type":"start-serve","id":"1"}\n{"type":"start-serve","id":"2"}\n',
  );
  assert.deepEqual(warnings.map(safeDiagnostic), [
    "Desktop operation failed (HOST_INVALID_REQUEST)",
    "Desktop operation failed (HOST_UNKNOWN_REQUEST)",
  ]);
  assert.equal(children.length, 1);
});

test("retry after a failed host repeats CLI lookup and starts a new process", async (context) => {
  const { hosts, children, lookedUp } = hostFixture(context);
  await hosts.open(firstId);
  children[0].close();
  assert.deepEqual(await hosts.retry(firstId), { state: "starting" });
  assert.deepEqual(lookedUp, [firstId, firstId]);
  assert.equal(children.length, 2);
});

test("retry waits for a rejected host to close before a new spawn", async (context) => {
  const { hosts, children } = hostFixture(context);
  await hosts.open(firstId);
  children[0].line({ type: "hello", hostVersion: 2, version: "0.40.0" });
  const pending = hosts.retry(firstId);
  await setImmediate();
  assert.equal(children.length, 1);
  children[0].close();
  assert.deepEqual(await pending, { state: "starting" });
  assert.equal(children.length, 2);
});

for (const reason of [
  "an idle stop",
  "exit after hello",
  "exit before hello",
]) {
  test(`open waits for close after ${reason} before starting one new host`, async (context) => {
    const { hosts, children, clock, lookedUp } = hostFixture(context);
    await hosts.open(firstId);
    const child = children[0];
    if (reason !== "exit before hello") child.hello();
    if (reason === "an idle stop") {
      clock.tick(600_000);
      assert.equal(child.stdin.writableEnded, true);
    } else child.emit("exit", 1);
    assert.equal(
      hosts.state(firstId).state,
      reason === "exit before hello" ? "starting" : "running",
    );

    const completed: unknown[] = [];
    const opening = hosts.open(firstId).then((state) => {
      completed.push(state);
      return state;
    });
    const secondOpen = hosts.open(firstId).then((state) => {
      completed.push(state);
      return state;
    });
    await setImmediate();
    assert.deepEqual(completed, []);
    assert.deepEqual(lookedUp, [firstId]);
    assert.equal(children.length, 1);

    child.close();
    assert.deepEqual(await Promise.all([opening, secondOpen]), [
      { state: "starting" },
      { state: "starting" },
    ]);
    assert.deepEqual(lookedUp, [firstId, firstId]);
    assert.equal(children.length, 2);
  });
}

test("a second open waits for the same CLI lookup, which cannot start a child after quit", async (context) => {
  const checking = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const { hosts, children } = hostFixture(context, {
    findCli: async () => {
      checking.resolve();
      await release.promise;
      return {
        state: "found",
        executable: "/checkout/node_modules/.bin/mokly",
      };
    },
  });
  const opening = hosts.open(firstId);
  await checking.promise;
  const completed: unknown[] = [];
  const reopening = hosts.open(firstId).then((state) => completed.push(state));
  await setImmediate();
  assert.deepEqual(completed, []);
  await hosts.stopAll();
  release.resolve();
  assert.deepEqual(await opening, { state: "stopped" });
  await reopening;
  assert.deepEqual(completed, [{ state: "stopped" }]);
  assert.equal(children.length, 0);
});

function windowDouble() {
  let address = "mokly-app://desktop/dashboard";
  let destroyed = false;
  const sent: unknown[][] = [];
  const contents = Object.assign(new EventEmitter(), {
    getURL: () => address,
    send: (...args: unknown[]) => sent.push(args),
  });
  const window = Object.assign(new EventEmitter(), {
    isDestroyed: () => destroyed,
    webContents: contents,
  });
  return {
    window: window as unknown as Parameters<typeof wireLocalWindow>[0],
    sent,
    navigate(url: string, inPage = false, main = true) {
      if (main) address = url;
      contents.emit(
        inPage ? "did-navigate-in-page" : "did-navigate",
        {},
        url,
        main,
      );
    },
    hide: () => window.emit("hide"),
    minimize: () => window.emit("minimize"),
    close() {
      destroyed = true;
      window.emit("closed");
    },
  };
}

test("ten idle minutes end the hidden host and main-frame navigation cancels its idle stop", async (context) => {
  const { hosts, children, clock } = hostFixture(context);
  const window = windowDouble();
  wireLocalWindow(window.window, hosts, unexpectedWarning);
  const local = `mokly-app://desktop/local/${firstId}?panel=switcher`;
  window.navigate(local);
  await hosts.open(firstId);
  await hosts.open(secondId);
  children.forEach((child) => child.hello());

  clock.tick(599_999);
  assert.deepEqual(
    children.map((child) => child.stdin.writableEnded),
    [false, false],
  );
  assert.equal(hosts.state(secondId).state, "running");
  clock.tick(1);
  assert.deepEqual(
    children.map((child) => child.stdin.writableEnded),
    [false, true],
  );
  children[1].close();

  const dashboard = "mokly-app://desktop/dashboard";
  window.navigate(dashboard, true);
  clock.tick(599_999);
  window.navigate(local, true);
  window.navigate(dashboard, true, false);
  window.hide();
  window.minimize();
  clock.tick(600_000);
  assert.equal(children[0].stdin.writableEnded, false);
  window.close();
  clock.tick(600_000);
  assert.equal(children[0].stdin.writableEnded, true);
  children[0].close();
  assert.deepEqual(hosts.state(firstId), { state: "stopped" });
});

test("a descendant address does not keep its checkout shown", async (context) => {
  const { hosts, children, clock } = hostFixture(context);
  const window = windowDouble();
  wireLocalWindow(window.window, hosts, unexpectedWarning);
  window.navigate(`mokly-app://desktop/local/${firstId}`);
  await hosts.open(firstId);
  const child = children[0];
  child.hello();
  window.navigate(`mokly-app://desktop/local/${firstId}/screens`, true);
  clock.tick(600_000);
  assert.equal(child.stdin.writableEnded, true);
  child.close();
});

test("a checkout that never sends hello stops after ten unseen minutes", async (context) => {
  const { hosts, children, clock } = hostFixture(context);
  const window = windowDouble();
  wireLocalWindow(window.window, hosts, unexpectedWarning);
  const local = `mokly-app://desktop/local/${firstId}`;
  window.navigate(local);
  await hosts.open(firstId);
  const child = children[0];
  clock.tick(600_000);
  assert.equal(child.stdin.writableEnded, false);
  assert.deepEqual(await hosts.open(firstId), { state: "starting" });
  assert.equal(children.length, 1);

  window.navigate("mokly-app://desktop/dashboard");
  clock.tick(599_999);
  assert.equal(child.stdin.writableEnded, false);
  clock.tick(1);
  assert.equal(child.stdin.writableEnded, true);
  child.close();
  assert.deepEqual(hosts.state(firstId), { state: "stopped" });
});

test("host events go to the desktop page while its window remains attached", async (context) => {
  const { hosts, children } = hostFixture(context);
  const window = windowDouble();
  wireLocalWindow(window.window, hosts, unexpectedWarning);
  await hosts.open(firstId);
  window.navigate("https://example.test/local/1234567890abcdef");
  children[0].hello();
  window.navigate("mokly-app://desktop/dashboard");
  window.close();
  children[0].close();
  assert.deepEqual(window.sent, [
    ["desktop-local:host-state", "1234567890abcdef", { state: "starting" }],
  ]);
});
