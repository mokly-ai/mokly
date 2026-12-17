import assert from "node:assert/strict";
import test from "node:test";

import {
  bridgeFixture,
  linkedId,
  mainId,
  sender,
} from "./local-ipc-fixture.js";

test("every local IPC handler refuses a subframe on the desktop origin", () => {
  const { handlers } = bridgeFixture();
  assert.equal(handlers.size, 7);
  for (const [channel, handler] of handlers)
    assert.throws(
      () => handler(sender("mokly-app://desktop/dashboard", true)),
      /requires the main desktop frame/,
      channel,
    );
});

test("every local IPC handler refuses the main frame on another origin", () => {
  const { handlers } = bridgeFixture();
  assert.equal(handlers.size, 7);
  for (const [channel, handler] of handlers)
    assert.throws(
      () => handler(sender("https://example.test/dashboard")),
      /requires the main desktop frame/,
      channel,
    );
});

test("folder calls admit picked or added absolute paths and validate a fresh config list", async () => {
  const fixture = bridgeFixture();
  assert.deepEqual(await fixture.invoke("readFolder", "relative"), {
    status: "invalid-arguments",
  });
  assert.deepEqual(
    await fixture.invoke("addRepository", "/unknown", "mokly.config.json"),
    { status: "invalid-arguments" },
  );
  assert.deepEqual(fixture.folders, []);

  assert.deepEqual(await fixture.invoke("chooseFolder"), {
    status: "read",
    folder: "/git/linked/src",
    repositoryFolder: "/git/main",
    name: "main",
    configurations: ["mokly.config.json", "src/mokly.config.json"],
  });
  fixture.configs(["mokly.config.json"]);
  assert.deepEqual(
    await fixture.invoke(
      "addRepository",
      "/git/linked/src",
      "src/mokly.config.json",
    ),
    {
      status: "configuration-missing",
      configurations: ["mokly.config.json"],
    },
  );
  assert.deepEqual(await fixture.store.list(), []);

  const expected = {
    folder: "/git/main",
    name: "main",
    configPath: "mokly.config.json",
    checkouts: [
      {
        id: "2d6cbe8765c6bb02",
        folder: "/git/main",
        branch: "main",
        origin: { host: "github.com", owner: "Owner", name: "Project" },
        host: { state: "starting" },
      },
      {
        id: "175e25e48e15c2b1",
        folder: "/git/linked",
        branch: null,
        origin: { host: "github.com", owner: "Owner", name: "Project" },
        host: { state: "stopped" },
      },
    ],
  };
  assert.deepEqual(
    await fixture.invoke(
      "addRepository",
      "/git/linked/src",
      "mokly.config.json",
    ),
    {
      status: "added",
      repository: expected,
      checkoutId: linkedId,
    },
  );
  assert.deepEqual(await fixture.invoke("repositories"), {
    homeFolder: "/reader",
    repositories: [expected],
  });
  assert.deepEqual(await fixture.lookupCheckout(linkedId), {
    id: linkedId,
    folder: "/git/linked",
    branch: null,
    configPath: "mokly.config.json",
  });
  assert.deepEqual(await fixture.invoke("readFolder", "/git/main"), {
    status: "read",
    folder: "/git/main",
    repositoryFolder: "/git/main",
    name: "main",
    configurations: ["mokly.config.json"],
  });
  fixture.configs(["mokly.config.json", "src/mokly.config.json"]);
  assert.deepEqual(
    await fixture.invoke(
      "addRepository",
      "/git/linked/src",
      "src/mokly.config.json",
    ),
    { status: "added", repository: expected, checkoutId: linkedId },
  );
  assert.deepEqual(fixture.gitCalls, [
    ["/git/main", ["remote", "get-url", "--", "origin"]],
    ["/git/linked", ["remote", "get-url", "--", "origin"]],
    ["/git/main", ["remote", "get-url", "--", "origin"]],
    ["/git/linked", ["remote", "get-url", "--", "origin"]],
    ["/git/main", ["remote", "get-url", "--", "origin"]],
    ["/git/linked", ["remote", "get-url", "--", "origin"]],
  ]);
});

test("a folder of a kept repository adds with the saved configuration path, also when its worktree lacks that path", async () => {
  const fixture = bridgeFixture();
  await fixture.store.add({
    folder: "/git/main",
    configPath: "mokly.config.json",
  });
  fixture.choose("/git/linked/src");
  await fixture.invoke("chooseFolder");
  fixture.configs(["src/mokly.config.json"]);
  const origin = { host: "github.com", owner: "Owner", name: "Project" };
  assert.deepEqual(
    await fixture.invoke(
      "addRepository",
      "/git/linked/src",
      "mokly.config.json",
    ),
    {
      status: "added",
      repository: {
        folder: "/git/main",
        name: "main",
        configPath: "mokly.config.json",
        checkouts: [
          {
            id: mainId,
            folder: "/git/main",
            branch: "main",
            origin,
            host: { state: "starting" },
          },
          {
            id: linkedId,
            folder: "/git/linked",
            branch: null,
            origin,
            host: { state: "stopped" },
          },
        ],
      },
      checkoutId: linkedId,
    },
  );
  assert.deepEqual(await fixture.store.list(), [
    { folder: "/git/main", configPath: "mokly.config.json" },
  ]);
});

test("the bridge reports no origin without a warning when Git exits with status 2", async () => {
  const fixture = bridgeFixture(
    Object.assign(new Error("missing origin"), { code: 2 }),
  );
  await fixture.store.add({
    folder: "/git/main",
    configPath: "mokly.config.json",
  });
  assert.deepEqual(await fixture.invoke("repositories"), noOriginAnswer());
  assert.deepEqual(fixture.warnings, []);
});

test("the bridge warns with a safe code when Git fails or returns more than one line", async () => {
  const remote = "https://reader:secret@github.com/owner/project.git";
  for (const output of [
    Object.assign(new Error(remote), { code: 128, stderr: remote }),
    `${remote}\n${remote}\n`,
  ]) {
    const fixture = bridgeFixture(output);
    await fixture.store.add({
      folder: "/git/main",
      configPath: "mokly.config.json",
    });
    assert.deepEqual(await fixture.invoke("repositories"), noOriginAnswer());
    assert.deepEqual(fixture.warnings, [
      { code: "GIT_ORIGIN_READ_FAILED" },
      { code: "GIT_ORIGIN_READ_FAILED" },
    ]);
  }
});

function noOriginAnswer() {
  return {
    homeFolder: "/reader",
    repositories: [
      {
        folder: "/git/main",
        name: "main",
        configPath: "mokly.config.json",
        checkouts: [
          {
            id: mainId,
            folder: "/git/main",
            branch: "main",
            origin: null,
            host: { state: "starting" },
          },
          {
            id: linkedId,
            folder: "/git/linked",
            branch: null,
            origin: null,
            host: { state: "stopped" },
          },
        ],
      },
    ],
  };
}

test("folder choice returns cancellation, outside Git and an empty config list as values", async () => {
  const fixture = bridgeFixture();
  fixture.choose(null);
  assert.deepEqual(await fixture.invoke("chooseFolder"), {
    status: "cancelled",
  });
  fixture.choose("/outside");
  assert.deepEqual(await fixture.invoke("chooseFolder"), {
    status: "not-repository",
    folder: "/outside",
  });
  fixture.choose("/git/linked/src");
  fixture.configs([]);
  assert.deepEqual(await fixture.invoke("chooseFolder"), {
    status: "read",
    folder: "/git/linked/src",
    repositoryFolder: "/git/main",
    name: "main",
    configurations: [],
  });
});

test("host IPC accepts only checkout IDs of sixteen lowercase hexadecimal characters", async () => {
  const fixture = bridgeFixture();
  assert.equal(await fixture.invoke("open", "aabbccddeeff001Z"), null);
  assert.equal(await fixture.invoke("retry", "2D6CBE8765C6BB02"), null);
  assert.deepEqual(fixture.hostCalls, []);
  assert.deepEqual(await fixture.invoke("open", mainId), { state: "starting" });
  assert.deepEqual(await fixture.invoke("retry", mainId), {
    state: "cli-missing",
  });
  assert.equal(await fixture.invoke("open", "0000000000000000"), null);
  assert.deepEqual(fixture.hostCalls, [
    ["open", "2d6cbe8765c6bb02"],
    ["retry", "2d6cbe8765c6bb02"],
    ["open", "0000000000000000"],
  ]);
});

test("check for updates calls the same updater when it is available", async () => {
  const fixture = bridgeFixture();
  assert.equal(await fixture.invoke("checkForUpdates"), false);
  assert.equal(fixture.updateChecks(), 0);
  fixture.enableUpdates();
  assert.equal(await fixture.invoke("checkForUpdates"), true);
  assert.equal(fixture.updateChecks(), 1);
});
