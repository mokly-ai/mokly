import { spawn } from "node:child_process";
import { homedir } from "node:os";

import type { BrowserWindow, Dialog, IpcMain } from "electron";

import { systemGitReader } from "./git-reader.js";
import { findHostCli } from "./host-cli.js";
import { signalHostGroup } from "./host-stop.js";
import { createHostSupervisor } from "./host-supervisor.js";
import { installLocalBridge } from "./local-ipc.js";
import { createLocalRepositories } from "./local-repositories.js";
import { wireLocalWindow } from "./local-window.js";
import { systemLoginPath } from "./login-path.js";
import { systemRepositoryStore } from "./repository-store.js";
import type { Updates } from "./updates.js";

interface LocalModeDependencies {
  ipc: Pick<IpcMain, "handle">;
  dialog: Pick<Dialog, "showOpenDialog">;
  userData: string;
  environment: NodeJS.ProcessEnv;
  updates(): Updates | undefined;
  warn(error: unknown): void;
}

export function prepareLocalMode(dependencies: LocalModeDependencies) {
  const { ipc, dialog, userData, environment, updates, warn } = dependencies;
  const loginPath = systemLoginPath(environment, warn);
  const repositories = createLocalRepositories({
    store: systemRepositoryStore(userData, warn),
    git: systemGitReader(environment, loginPath, warn),
    warn,
  });
  const hosts = createHostSupervisor({
    userData,
    checkout: repositories.checkout,
    findCli: findHostCli,
    environment: async () => ({ ...environment, PATH: await loginPath() }),
    spawn,
    signalGroup: signalHostGroup,
    schedule(callback, delay) {
      const timer = setTimeout(callback, delay);
      return () => clearTimeout(timer);
    },
    warn,
  });
  let active: BrowserWindow | undefined;
  installLocalBridge(ipc, {
    homeFolder: homedir(),
    async chooseFolder() {
      if (!active || active.isDestroyed()) return null;
      const result = await dialog.showOpenDialog(active, {
        properties: ["openDirectory"],
      });
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    repositories,
    hosts,
    updates,
    warn,
  });
  return {
    wireWindow(window: BrowserWindow) {
      active = window;
      wireLocalWindow(window, hosts, warn);
      window.once("closed", () => {
        if (active === window) active = undefined;
      });
    },
    stopAll: hosts.stopAll,
  };
}
