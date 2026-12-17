import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

import { followHost } from "../host-process.js";
import { signalHostGroup, type HostSignal } from "../host-stop.js";
import type { HostState } from "../local-bridge.js";

const worker = `
  process.on("SIGTERM", () => {
    console.log(JSON.stringify({ type: "branch", branch: "term" }));
  });
  process.stdin.resume();
  setInterval(() => {}, 60_000);
  console.log(JSON.stringify({ type: "hello", hostVersion: 1, version: "0.31.2" }));
`;
const launcherScript = `
  const { spawn } = require("node:child_process");
  process.on("SIGTERM", () => {});
  spawn(process.execPath, ["-e", ${JSON.stringify(worker)}], { stdio: "inherit" });
`;

test(
  "real group escalation stops a launcher and its stream-holding child",
  { timeout: 10_000 },
  async (context) => {
    const clock = context.mock.timers;
    clock.enable({ apis: ["setTimeout"] });
    const launcher = spawn(process.execPath, ["-e", launcherScript], {
      detached: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const exited =
      Promise.withResolvers<[number | null, NodeJS.Signals | null]>();
    launcher.once("exit", (code, signal) => exited.resolve([code, signal]));
    let streamsClosed = false;
    launcher.once("close", () => {
      streamsClosed = true;
    });
    context.after(() => {
      if (!streamsClosed && launcher.pid !== undefined)
        signalHostGroup(launcher.pid, "SIGKILL");
    });

    const ready = Promise.withResolvers<void>();
    const receivedTerm = Promise.withResolvers<void>();
    const states: HostState[] = [];
    const signals: [number, HostSignal][] = [];
    const host = followHost(launcher, {
      schedule(callback, delay) {
        const timer = setTimeout(callback, delay);
        return () => clearTimeout(timer);
      },
      signalGroup(pid, signal) {
        signalHostGroup(pid, signal);
        signals.push([pid, signal]);
      },
      publish(state) {
        states.push(state);
        if (state.state === "running") {
          ready.resolve();
          if (state.branch === "term") receivedTerm.resolve();
        }
      },
      onInactive: () => {},
      warn: assert.fail,
    });
    const earlyClose = host.closed.then(() => "closed");
    assert.equal(await Promise.race([ready.promise, earlyClose]), undefined);
    host.stop("idle");
    clock.tick(10_000);
    assert.deepEqual(signals, [[launcher.pid, "SIGTERM"]]);
    assert.equal(
      await Promise.race([receivedTerm.promise, earlyClose]),
      undefined,
    );
    assert.equal(streamsClosed, false);
    clock.tick(10_000);
    assert.deepEqual(signals, [
      [launcher.pid, "SIGTERM"],
      [launcher.pid, "SIGKILL"],
    ]);
    assert.deepEqual(await exited.promise, [null, "SIGKILL"]);
    await host.closed;
    assert.equal(streamsClosed, true);
    assert.deepEqual(states.at(-1), { state: "stopped" });
  },
);
