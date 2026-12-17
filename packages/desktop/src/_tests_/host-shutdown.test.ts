import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import { followHost } from "../host-process.js";
import type { HostSignal } from "../host-stop.js";
import type { HostState } from "../local-bridge.js";

import { firstId, HostDouble, hostFixture, secondId } from "./host-double.js";

test("idle escalation reaches the group after the launcher exits and waits for stream close", async (context) => {
  const clock = context.mock.timers;
  clock.enable({ apis: ["setTimeout"] });
  const child = new HostDouble(1234);
  const signals: [number, HostSignal][] = [];
  const states: HostState[] = [];
  const host = followHost(child, {
    schedule(callback, delay) {
      const timer = setTimeout(callback, delay);
      return () => clearTimeout(timer);
    },
    signalGroup: (pid, signal) => signals.push([pid, signal]),
    publish: (state) => states.push(state),
    onInactive: () => {},
    warn: assert.fail,
  });
  child.hello();
  const events: string[] = [];
  const closed = host.closed.then(() => events.push("closed"));

  host.stop("idle");
  assert.equal(child.stdin.writableEnded, true);
  clock.tick(9_999);
  assert.deepEqual(signals, []);
  clock.tick(1);
  assert.deepEqual(signals, [[1234, "SIGTERM"]]);
  child.emit("exit", null, "SIGKILL");
  clock.tick(9_999);
  assert.deepEqual(signals, [[1234, "SIGTERM"]]);
  clock.tick(1);
  assert.deepEqual(signals, [
    [1234, "SIGTERM"],
    [1234, "SIGKILL"],
  ]);
  await setImmediate();
  assert.deepEqual(events, []);
  child.close();
  await closed;
  assert.deepEqual(events, ["closed"]);
  assert.deepEqual(states.at(-1), { state: "stopped" });
});

test("an unrequested launcher exit ends input, escalates and drains complete lines before Failed", async (context) => {
  const { hosts, children, clock, signals } = hostFixture(context);
  const states: HostState[] = [];
  hosts.onState((_id, state) => states.push(state));
  await hosts.open(firstId);
  const child = children[0];
  child.stderr.write("before hello");
  child.hello();
  child.stderr.write("after hello");
  child.emit("exit", 0);
  assert.equal(child.stdin.writableEnded, true);
  child.line({ type: "branch", branch: "late" });
  child.stdout.write('{"type":"branch","branch":"unterminated"}');
  clock.tick(10_000);
  assert.deepEqual(signals, [[child.pid, "SIGTERM"]]);
  clock.tick(10_000);
  assert.deepEqual(signals, [
    [child.pid, "SIGTERM"],
    [child.pid, "SIGKILL"],
  ]);
  child.close();
  assert.deepEqual(states.slice(2), [
    {
      state: "running",
      version: "0.31.2",
      serve: { state: "starting" },
      branch: "late",
    },
    { state: "failed", message: null },
  ]);
});

test("quit ends every input and escalates only open groups at two and four seconds", async (context) => {
  const { hosts, children, clock, signals } = hostFixture(context);
  await hosts.open(firstId);
  await hosts.open(secondId);
  const events: string[] = [];
  const stopped = hosts.stopAll().then(() => events.push("quit complete"));
  assert.deepEqual(
    children.map((child) => child.stdin.writableEnded),
    [true, true],
  );
  clock.tick(1_999);
  assert.deepEqual(signals, []);
  children[0].close();
  clock.tick(1);
  assert.deepEqual(signals, [[children[1].pid, "SIGTERM"]]);
  clock.tick(1_999);
  assert.deepEqual(signals, [[children[1].pid, "SIGTERM"]]);
  clock.tick(1);
  assert.deepEqual(signals, [
    [children[1].pid, "SIGTERM"],
    [children[1].pid, "SIGKILL"],
  ]);
  await setImmediate();
  events.push("second host still open");
  children[1].close();
  await stopped;
  assert.deepEqual(events, ["second host still open", "quit complete"]);
  assert.deepEqual(hosts.state(firstId), { state: "stopped" });
  assert.deepEqual(hosts.state(secondId), { state: "stopped" });
});

test("quit replaces the idle group's deadlines when a stop is already in progress", async (context) => {
  const { hosts, children, clock, signals } = hostFixture(context);
  await hosts.open(firstId);
  const child = children[0];
  clock.tick(600_000);
  assert.equal(child.stdin.writableEnded, true);
  clock.tick(1_000);

  const stopped = hosts.stopAll();
  clock.tick(2_000);
  assert.deepEqual(signals, [[child.pid, "SIGTERM"]]);
  clock.tick(2_000);
  assert.deepEqual(signals, [
    [child.pid, "SIGTERM"],
    [child.pid, "SIGKILL"],
  ]);
  // Even with the streams held open, the old idle deadlines have gone.
  clock.tick(20_000);
  assert.deepEqual(signals, [
    [child.pid, "SIGTERM"],
    [child.pid, "SIGKILL"],
  ]);
  child.close();
  await stopped;
  assert.deepEqual(hosts.state(firstId), { state: "stopped" });
});
