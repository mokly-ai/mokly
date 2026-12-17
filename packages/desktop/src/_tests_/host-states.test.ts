import assert from "node:assert/strict";
import test from "node:test";

import type { HostState } from "../local-bridge.js";

import { firstId, hostFixture, secondId } from "./host-double.js";

test("open gives the stopped default and reports a missing executable without spawning", async (context) => {
  const { hosts, spawns, install } = hostFixture(context);
  install.executable = false;
  assert.deepEqual(hosts.state(firstId), { state: "stopped" });
  assert.equal(await hosts.open("0000000000000000"), null);
  assert.deepEqual(await hosts.open(firstId), { state: "cli-missing" });
  assert.deepEqual(hosts.state(secondId), { state: "stopped" });
  assert.deepEqual(spawns, []);
});

test("open looks up the CLI again after a missing executable is installed", async (context) => {
  const { hosts, children, install, lookedUp } = hostFixture(context);
  install.executable = false;
  assert.deepEqual(await hosts.open(firstId), { state: "cli-missing" });

  install.executable = true;
  assert.deepEqual(await hosts.open(firstId), { state: "starting" });
  assert.deepEqual(lookedUp, [firstId, firstId]);
  assert.equal(children.length, 1);
});

test("open starts a new host after a failure", async (context) => {
  const { hosts, children, lookedUp } = hostFixture(context);
  await hosts.open(firstId);
  children[0].close();
  assert.deepEqual(hosts.state(firstId), { state: "failed", message: null });

  assert.deepEqual(await hosts.open(firstId), { state: "starting" });
  assert.deepEqual(lookedUp, [firstId, firstId]);
  assert.equal(children.length, 2);
});

test("open returns the running host without another lookup or spawn", async (context) => {
  const { hosts, children, lookedUp } = hostFixture(context);
  await hosts.open(firstId);
  children[0].hello();

  const reopening = hosts.open(firstId);
  children[0].close();
  assert.deepEqual(await reopening, {
    state: "running",
    version: "0.31.2",
    serve: { state: "starting" },
    branch: null,
  });
  assert.deepEqual(lookedUp, [firstId]);
  assert.equal(children.length, 1);
});

test("a readable CLI version below the floor prevents a host start", async (context) => {
  const { hosts, spawns, install, lookedUp } = hostFixture(context);
  install.version = "0.30.99";
  assert.deepEqual(await hosts.open(firstId), {
    state: "cli-old",
    version: "0.30.99",
    floor: "0.31.0",
  });
  assert.deepEqual(spawns, []);
  assert.deepEqual(await hosts.open(firstId), {
    state: "cli-old",
    version: "0.30.99",
    floor: "0.31.0",
  });
  assert.deepEqual(lookedUp, [firstId, firstId]);
  install.version = "0.31.1";
  assert.deepEqual(await hosts.retry(firstId), { state: "starting" });
  assert.deepEqual(lookedUp, [firstId, firstId, firstId]);
  assert.equal(spawns.length, 1);
});

for (const [version, expected] of [
  [2, { state: "cli-new", version: "0.40.0" }],
  [0, { state: "cli-old", version: "0.40.0", floor: "0.31.0" }],
] as const) {
  test(`hello with protocol version ${version} reports ${expected.state} and closes the lifeline`, async (context) => {
    const { hosts, children } = hostFixture(context);
    await hosts.open(firstId);
    const child = children[0];
    child.line({ type: "hello", hostVersion: version, version: "0.40.0" });
    assert.deepEqual(hosts.state(firstId), expected);
    assert.equal(child.stdin.writableEnded, true);
    child.close();
    assert.deepEqual(hosts.state(firstId), expected);
  });
}

test("one direct spawn enters starting and publishes ready and branch changes", async (context) => {
  const { hosts, children, spawns } = hostFixture(context);
  const states: [string, HostState][] = [];
  const unsubscribe = hosts.onState((id, state) => states.push([id, state]));
  assert.deepEqual(
    await Promise.all([hosts.open(firstId), hosts.open(firstId)]),
    [{ state: "starting" }, { state: "starting" }],
  );
  assert.deepEqual(spawns, [
    [
      "/checkout/node_modules/.bin/mokly",
      [
        "host",
        "--config",
        "/checkout/ui/mokly.config.json",
        "--host-origin",
        "mokly-app://desktop",
        "--state",
        "/data/hosts/1234567890abcdef",
      ],
      {
        cwd: "/checkout",
        env: { PATH: "/login/bin", HOME: "/reader" },
        stdio: ["pipe", "pipe", "pipe"],
        detached: false,
        shell: false,
      },
    ],
  ]);
  const child = children[0];
  assert.equal(child.stdin.writableEnded, false);
  child.hello();
  const ready = {
    type: "serve",
    state: "ready",
    url: "http://127.0.0.1:12345",
    extra: 42,
  };
  child.line(ready);
  child.line(ready);
  const branch = Buffer.from('{"type":"branch","branch":"café"}\n');
  const split = branch.indexOf(0xc3) + 1;
  child.stdout.write(branch.subarray(0, split));
  child.stdout.write(branch.subarray(split));
  unsubscribe();
  child.line({ type: "branch", branch: null });
  assert.deepEqual(states, [
    ["1234567890abcdef", { state: "starting" }],
    [
      "1234567890abcdef",
      {
        state: "running",
        version: "0.31.2",
        serve: { state: "starting" },
        branch: null,
      },
    ],
    [
      "1234567890abcdef",
      {
        state: "running",
        version: "0.31.2",
        serve: { state: "ready", url: "http://127.0.0.1:12345" },
        branch: null,
      },
    ],
    [
      "1234567890abcdef",
      {
        state: "running",
        version: "0.31.2",
        serve: { state: "ready", url: "http://127.0.0.1:12345" },
        branch: "café",
      },
    ],
  ]);
});

test("failure before hello waits for stream close and gives the trimmed stderr tail", async (context) => {
  const { hosts, children } = hostFixture(context);
  await hosts.open(firstId);
  const child = children[0];
  child.stderr.write("discard me".repeat(9_000));
  child.emit("exit", 1);
  assert.deepEqual(hosts.state(firstId), { state: "starting" });
  child.stderr.write(" ".repeat(65_522) + "  bad config \n");
  child.close();
  assert.deepEqual(hosts.state(firstId), {
    state: "failed",
    message: "bad config",
  });
});

test("a first line other than hello ends the host and reports failure", async (context) => {
  const { hosts, children, warnings } = hostFixture(context);
  await hosts.open(firstId);
  const child = children[0];
  child.line({ type: "branch", branch: "main" });
  assert.deepEqual(hosts.state(firstId), { state: "failed", message: null });
  assert.equal(child.stdin.writableEnded, true);
  child.hello();
  child.close();
  assert.deepEqual(hosts.state(firstId), { state: "failed", message: null });
  assert.deepEqual(warnings, [{ code: "HOST_LINE_UNREADABLE" }]);
});

test("an unexpected exit after hello drains complete lines without a goodbye", async (context) => {
  const { hosts, children } = hostFixture(context);
  const states: HostState[] = [];
  hosts.onState((_id, state) => states.push(state));
  await hosts.open(firstId);
  const child = children[0];
  child.stderr.write("before hello");
  child.hello();
  child.stderr.write("after hello");
  child.emit("exit", 0);
  child.line({ type: "branch", branch: "late" });
  child.stdout.write('{"type":"branch","branch":"unterminated"}');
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

test("a spawn error after CLI lookup reports the operating system message", async (context) => {
  const { hosts, children } = hostFixture(context);
  await hosts.open(firstId);
  const child = children[0];
  child.emit(
    "error",
    Object.assign(new Error("spawn mokly EACCES"), { code: "EACCES" }),
  );
  child.close();
  assert.deepEqual(hosts.state(firstId), {
    state: "failed",
    message: "spawn mokly EACCES",
  });
});

test("the running host skips an oversized line, malformed JSON and an unknown line type", async (context) => {
  const { hosts, children, warnings } = hostFixture(context);
  await hosts.open(firstId);
  const child = children[0];
  child.hello();
  child.stdout.write(Buffer.alloc(16 * 1024 * 1024, 0x20));
  child.stdout.write("  ");
  child.stdout.write(
    'more\nnot JSON\n{"type":"future"}\n{"type":"branch","branch":"next"}\n',
  );
  assert.deepEqual(warnings, [
    { code: "HOST_LINE_TOO_LONG" },
    { code: "HOST_LINE_UNREADABLE" },
  ]);
  assert.deepEqual(hosts.state(firstId), {
    state: "running",
    version: "0.31.2",
    serve: { state: "starting" },
    branch: "next",
  });
});
