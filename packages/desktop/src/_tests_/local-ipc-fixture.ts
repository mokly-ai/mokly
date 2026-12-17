import assert from "node:assert/strict";

import type { IpcMain, IpcMainInvokeEvent } from "electron";

import { checkoutId, createGitReader } from "../git-reader.js";
import type { LocalCallMethod, LocalChannel } from "../local-bridge.js";
import { installLocalBridge } from "../local-ipc.js";
import { createLocalRepositories } from "../local-repositories.js";
import { createRepositoryStore } from "../repository-store.js";

import { memoryFiles } from "./repository-files.js";

export const mainId = "2d6cbe8765c6bb02";
export const linkedId = "175e25e48e15c2b1";

export function sender(url: string, subframe = false) {
  const mainFrame = { url };
  return {
    sender: { mainFrame },
    senderFrame: subframe ? { url } : mainFrame,
  } as unknown as IpcMainInvokeEvent;
}

export function bridgeFixture(
  originOutput:
    | string
    | Error
    | ((
        folder: string,
      ) =>
        | string
        | Promise<string>) = "https://reader:secret@GitHub.com/Owner/Project.git\n",
) {
  type Listener = Parameters<IpcMain["handle"]>[1];
  const handlers = new Map<string, Listener>();
  const store = createRepositoryStore("/data", memoryFiles(), (error) =>
    assert.fail(String(error)),
  );
  const folders: string[] = [];
  const gitCalls: [string, string[]][] = [];
  const warnings: unknown[] = [];
  const hostCalls: [string, string][] = [];
  let chosen: string | null = "/git/linked/src";
  let configurations = ["mokly.config.json", "src/mokly.config.json"];
  let updatesAvailable = false;
  let updateChecks = 0;
  const gitReader = createGitReader({
    async run(folder, args) {
      gitCalls.push([folder, args]);
      if (originOutput instanceof Error) throw originOutput;
      return typeof originOutput === "function"
        ? originOutput(folder)
        : originOutput;
    },
    directory: () => assert.fail("unexpected directory read"),
    warn: (error) => warnings.push(error),
  });
  const repositories = createLocalRepositories({
    store,
    git: {
      ...gitReader,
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
    gitCalls,
    warnings,
    lookupCheckout: repositories.checkout,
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
    async invoke(
      method: LocalCallMethod,
      ...args: unknown[]
    ): Promise<unknown> {
      const channel: LocalChannel<LocalCallMethod> = `desktop-local:${method}`;
      const handler = handlers.get(channel);
      assert.ok(handler, channel);
      return handler(sender("mokly-app://desktop/dashboard"), ...args);
    },
  };
}
