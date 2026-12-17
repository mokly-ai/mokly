import assert from "node:assert/strict";
import test from "node:test";

import type { IpcMain, IpcMainInvokeEvent } from "electron";

import { checkoutId } from "../git-reader.js";
import { installLocalBridge } from "../local-ipc.js";
import { createLocalRepositories } from "../local-repositories.js";
import { createRepositoryStore } from "../repository-store.js";

import { memoryFiles } from "./repository-files.js";

const mainId = "2d6cbe8765c6bb02";
const linkedId = "175e25e48e15c2b1";

function sender(url: string, subframe = false) {
  const mainFrame = { url };
  return {
    sender: { mainFrame },
    senderFrame: subframe ? { url } : mainFrame,
  } as unknown as IpcMainInvokeEvent;
}

function bridgeFixture() {
  type Listener = Parameters<IpcMain["handle"]>[1];
  const handlers = new Map<string, Listener>();
  const store = createRepositoryStore("/data", memoryFiles(), (error) =>
    assert.fail(String(error)),
  );
  const folders: string[] = [];
  const hostCalls: [string, string][] = [];
  let chosen: string | null = "/git/linked/src";
  let configurations = ["mokly.config.json", "src/mokly.config.json"];
  let updatesAvailable = false;
  let updateChecks = 0;
  const repositories = createLocalRepositories({
    store,
    git: {
      async readFolder(folder) {
        folders.push(folder);
        if (folder === "/outside") return null;
        return {
          repositoryFolder: "/git/main",
          name: "main",
          realRoot: "/git/linked",
          configurations,
        };
      },
      checkouts: async ({ configPath }) => [
        {
          id: checkoutId("/git/main", configPath),
          folder: "/git/main",
          branch: "main",
        },
        {
          id: checkoutId("/git/linked", configPath),
          folder: "/git/linked",
          branch: null,
        },
      ],
    },
    warn: assert.fail,
  });
  installLocalBridge(
    {
      handle: (channel, listener) => {
        handlers.set(channel, listener);
      },
    },
    {
      homeFolder: "/reader",
      chooseFolder: async () => chosen,
      repositories,
      hosts: {
        state: (id) =>
          id === mainId ? { state: "starting" } : { state: "stopped" },
        open: async (id) => {
          hostCalls.push(["open", id]);
          return id === mainId ? { state: "starting" } : null;
        },
        retry: async (id) => {
          hostCalls.push(["retry", id]);
          return id === mainId ? { state: "cli-missing" } : null;
        },
      },
      updates: () => ({
        available: updatesAvailable,
        check: async () => {
          updateChecks++;
        },
      }),
      warn: assert.fail,
    },
  );
  return {
    handlers,
    store,
    folders,
    hostCalls,
    choose: (folder: typeof chosen) => {
      chosen = folder;
    },
    configs: (paths: string[]) => {
      configurations = paths;
    },
    enableUpdates: () => {
      updatesAvailable = true;
    },
    updateChecks: () => updateChecks,
    async invoke(channel: string, ...args: unknown[]): Promise<unknown> {
      const handler = handlers.get(`desktop-local:${channel}`);
      assert.ok(handler, channel);
      return handler(sender("mokly-app://desktop/dashboard"), ...args);
    },
  };
}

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
  assert.deepEqual(await fixture.invoke("read-folder", "relative"), {
    status: "invalid-arguments",
  });
  assert.deepEqual(
    await fixture.invoke("add-repository", "/unknown", "mokly.config.json"),
    { status: "invalid-arguments" },
  );
  assert.deepEqual(fixture.folders, []);

  assert.deepEqual(await fixture.invoke("choose-folder"), {
    status: "read",
    folder: "/git/linked/src",
    repositoryFolder: "/git/main",
    name: "main",
    configurations: ["mokly.config.json", "src/mokly.config.json"],
  });
  fixture.configs(["mokly.config.json"]);
  assert.deepEqual(
    await fixture.invoke(
      "add-repository",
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
        host: { state: "starting" },
      },
      {
        id: "175e25e48e15c2b1",
        folder: "/git/linked",
        branch: null,
        host: { state: "stopped" },
      },
    ],
  };
  assert.deepEqual(
    await fixture.invoke(
      "add-repository",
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
  assert.deepEqual(await fixture.invoke("read-folder", "/git/main"), {
    status: "read",
    folder: "/git/main",
    repositoryFolder: "/git/main",
    name: "main",
    configurations: ["mokly.config.json"],
  });
  fixture.configs(["mokly.config.json", "src/mokly.config.json"]);
  assert.deepEqual(
    await fixture.invoke(
      "add-repository",
      "/git/linked/src",
      "src/mokly.config.json",
    ),
    { status: "added", repository: expected, checkoutId: linkedId },
  );
});

test("folder choice returns cancellation, outside Git and an empty config list as values", async () => {
  const fixture = bridgeFixture();
  fixture.choose(null);
  assert.deepEqual(await fixture.invoke("choose-folder"), {
    status: "cancelled",
  });
  fixture.choose("/outside");
  assert.deepEqual(await fixture.invoke("choose-folder"), {
    status: "not-repository",
    folder: "/outside",
  });
  fixture.choose("/git/linked/src");
  fixture.configs([]);
  assert.deepEqual(await fixture.invoke("choose-folder"), {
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
  assert.equal(await fixture.invoke("check-for-updates"), false);
  assert.equal(fixture.updateChecks(), 0);
  fixture.enableUpdates();
  assert.equal(await fixture.invoke("check-for-updates"), true);
  assert.equal(fixture.updateChecks(), 1);
});
