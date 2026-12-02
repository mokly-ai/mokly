import assert from "node:assert/strict";
import childProcess from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";

import type { AcceptanceBuild } from "../scripts/large/acceptance_build.js";
import { benchmark } from "../scripts/large/benchmark.js";
import {
  buildLiveness,
  buildLivenessMessage,
  completeLineObserver,
  outputLiveness,
  reservationPath,
  type LivenessTimer,
} from "../scripts/large/build_liveness.js";

import { largeFixtureWithCli } from "./helpers/large_fake_cli.js";

interface Entry {
  callback: () => void;
  cancelled: boolean;
}

class ManualTimer implements LivenessTimer {
  entries: Entry[] = [];

  constructor(private readonly onSchedule?: (entry: Entry) => void) {}

  schedule(callback: () => void, delayMs: number) {
    assert.equal(delayMs, 300_000);
    const entry: Entry = { callback, cancelled: false };
    this.entries.push(entry);
    this.onSchedule?.(entry);
    return () => {
      entry.cancelled = true;
    };
  }

  fire(entry: Entry) {
    if (!entry.cancelled) entry.callback();
  }
}

const acceptanceBuild: AcceptanceBuild = {
  profile: "release",
  target: "test-target",
  binarySha256: "b".repeat(64),
  sourceCommit: "test-commit",
  sourceTree: "test-tree",
  dirty: false,
};

test("a complete line before each window keeps a build running across several windows", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let complete = () => {};
  const done = new Promise<void>((resolve) => {
    complete = resolve;
  });
  let stopped = 0;
  const liveness = buildLiveness({ done }, "/fixture", 300_000, async () => {
    stopped++;
    complete();
  });
  const pending = liveness.wait();
  const stdout = completeLineObserver(liveness.line);
  const stderr = completeLineObserver(liveness.line);
  for (let window = 0; window < 4; window++) {
    t.mock.timers.tick(299_999);
    (window % 2 === 0 ? stdout : stderr)(Buffer.from("progress\n"));
    assert.equal(stopped, 0);
  }
  complete();
  await pending;
  t.mock.timers.tick(300_000);
  assert.equal(stopped, 0);
});

test("a silent build expires its liveness window", () => {
  const timer = new ManualTimer();
  let expired = 0;
  outputLiveness(300_000, () => expired++, timer);

  timer.fire(timer.entries[0]!);

  assert.equal(expired, 1);
});

test("liveness observes complete lines split across either output stream", () => {
  let lines = 0;
  const stdout = completeLineObserver(() => lines++);
  const stderr = completeLineObserver(() => lines++);

  stdout(Buffer.from("first"));
  stdout(Buffer.from(" line\nsecond\npartial"));
  stderr(Buffer.from("error\n"));
  stderr(Buffer.from("line"));

  assert.equal(lines, 3);
});

test("liveness failure names an existing reservation and omits an absent one", async () => {
  const root = "/fixture";
  const lock = reservationPath(root);
  const held = await buildLivenessMessage(root, 300_000, async (file) => {
    assert.equal(file, lock);
    return true;
  });
  const clear = await buildLivenessMessage(root, 300_000, async (file) => {
    assert.equal(file, lock);
    return false;
  });

  assert.match(held, /Build wrote no output line for 300 seconds/);
  assert.match(held, new RegExp(`Inspect.*${lock}.*remove`));
  assert.doesNotMatch(clear, /mokly-static/);
});

test("a silent build reports liveness and its reservation path", async (t) => {
  const { fixture } = await largeFixtureWithCli(
    t,
    "large-build-liveness",
    "setInterval(() => {}, 1000);",
  );
  const lock = reservationPath(fixture.root);
  await fs.mkdir(lock, { recursive: true });
  let announced = (_entry: Entry) => {};
  const waiting = new Promise<Entry>((resolve) => {
    announced = resolve;
  });
  const timer = new ManualTimer((entry) => {
    if (timer.entries.length === 2) announced(entry);
  });
  const pending = benchmark(fixture, ["build"], 1, {
    memoryStopKiB: 0,
    acceptanceForFixture: async () => acceptanceBuild,
    buildLivenessTimer: timer,
  });
  const rejection = assert.rejects(
    pending,
    new RegExp(
      `Build wrote no output line for 300 seconds.*Inspect.*${lock}.*remove`,
    ),
  );
  const entry = await Promise.race([waiting, rejection]);
  assert.ok(entry, "build must announce its cache before it becomes silent");
  timer.fire(entry);
  await rejection;
  const report = JSON.parse(
    await fs.readFile(
      path.join(fixture.root, ".context/measurements.json"),
      "utf8",
    ),
  );
  const result = report.results[0];
  assert.ok(result && typeof result === "object" && "reason" in result);
  assert.equal(result.state, "cold");
  assert.match(String(result.reason), /harness liveness limit/);
  assert.ok((await fs.stat(lock)).isDirectory());
});

test("builds share acceptance and forward complete lines from both output streams", async (t) => {
  const { fixture } = await largeFixtureWithCli(
    t,
    "large-build-liveness",
    "process.stdout.write('one\\ntwo\\npartial'); process.stderr.write('three\\nfour\\npartial');",
  );
  const timer = new ManualTimer();
  let acceptanceCalls = 0;
  const report = await benchmark(fixture, ["build", "build"], 1, {
    memoryStopKiB: 0,
    acceptanceForFixture: async () => {
      acceptanceCalls++;
      return acceptanceBuild;
    },
    buildLivenessTimer: timer,
  });

  assert.equal(acceptanceCalls, 1);
  assert.equal(report.results.length, 4);
  for (const result of report.results) {
    assert.ok(result && "status" in result && "acceptanceBuild" in result);
    assert.equal(result.status, "measured");
    assert.deepEqual(result.acceptanceBuild, acceptanceBuild);
  }
  assert.equal(timer.entries.length, 24);
  assert.ok(timer.entries.every((entry) => entry.cancelled));
});

test("SIGKILL after a liveness expiry still reports the liveness message", async (t) => {
  const { fixture, cli } = await largeFixtureWithCli(
    t,
    "large-build-liveness",
    "process.on('SIGTERM', () => {}); process.stderr.write('ready\\n'); setInterval(() => {}, 1000);",
  );
  let spawned = (_child: ChildProcess) => {};
  const started = new Promise<ChildProcess>((resolve) => {
    spawned = resolve;
  });
  const spawn = childProcess.spawn;
  t.mock.method(childProcess, "spawn", (...args: Parameters<typeof spawn>) => {
    if (args[1]?.[0] !== cli || args[1]?.[1] !== "build") return spawn(...args);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const child = spawn(...args);
    child.once("spawn", () => spawned(child));
    return child;
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  const pending = assert.rejects(
    benchmark(fixture, ["build"], 1, {
      memoryStopKiB: 0,
      acceptanceForFixture: async () => acceptanceBuild,
    }),
    {
      message:
        "Build wrote no output line for 300 seconds, the harness liveness limit.",
    },
  );
  const child = await started;
  assert.ok(child.stderr && child.stdout);
  await Promise.all([once(child.stderr, "data"), once(child.stdout, "data")]);
  t.mock.timers.tick(299_999);
  assert.equal(child.signalCode, null);
  t.mock.timers.tick(1);
  t.mock.timers.tick(10_000);
  await pending;
  assert.equal(child.signalCode, "SIGKILL");
});
