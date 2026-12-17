import { isAbsolute } from "node:path";

import type { IpcMain } from "electron";

import { requireDesktopFrame } from "./desktop-frame.js";
import { checkoutId } from "./git-reader.js";
import type { createHostSupervisor } from "./host-supervisor.js";
import type {
  AddRepositoryResult,
  FolderRead,
  LocalFailure,
  LocalRepositories,
  LocalRepository,
} from "./local-bridge.js";
import type {
  createLocalRepositories,
  Repository,
} from "./local-repositories.js";
import type { Updates } from "./updates.js";

const INVALID: LocalFailure = { status: "invalid-arguments" };
const UNAVAILABLE: LocalFailure = { status: "unavailable" };

export function isCheckoutId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{16}$/.test(value);
}

function absoluteFolder(value: unknown): value is string {
  return (
    typeof value === "string" && isAbsolute(value) && !value.includes("\0")
  );
}

interface LocalBridgeDependencies {
  homeFolder: string;
  chooseFolder(): Promise<string | null>;
  repositories: ReturnType<typeof createLocalRepositories>;
  hosts: Pick<
    ReturnType<typeof createHostSupervisor>,
    "state" | "open" | "retry"
  >;
  updates(): Pick<Updates, "available" | "check"> | undefined;
  warn(error: unknown): void;
}

export function installLocalBridge(
  ipc: Pick<IpcMain, "handle">,
  dependencies: LocalBridgeDependencies,
) {
  const { repositories, hosts, homeFolder, warn } = dependencies;
  const picked = new Set<string>();
  const view = (repository: Repository): LocalRepository => ({
    ...repository,
    checkouts: repository.checkouts.map((checkout) => ({
      ...checkout,
      host: hosts.state(checkout.id),
    })),
  });
  const allowed = (folder: string) =>
    picked.has(folder) || repositories.hasFolder(folder);

  async function report<T, F>(
    run: () => Promise<T>,
    failure: F,
  ): Promise<T | F> {
    try {
      return await run();
    } catch (error) {
      warn(error);
      return failure;
    }
  }

  function handle(
    channel: string,
    run: (...args: unknown[]) => Promise<unknown>,
  ) {
    ipc.handle(`desktop-local:${channel}`, (event, ...args: unknown[]) => {
      requireDesktopFrame(event);
      return run(...args);
    });
  }

  async function read(folder: string): Promise<FolderRead> {
    const result = await repositories.readFolder(folder);
    return result === null
      ? { status: "not-repository", folder }
      : {
          status: "read",
          folder,
          repositoryFolder: result.repositoryFolder,
          name: result.name,
          configurations: result.configurations,
        };
  }

  handle("repositories", async (): Promise<LocalRepositories> =>
    report(
      async () => ({
        homeFolder,
        repositories: (await repositories.list()).map(view),
      }),
      { homeFolder, repositories: [] },
    ),
  );

  handle("choose-folder", () =>
    report(async (): Promise<FolderRead> => {
      const folder = await dependencies.chooseFolder();
      if (folder === null) return { status: "cancelled" };
      if (!absoluteFolder(folder))
        throw new Error("The folder dialog did not return an absolute path");
      picked.add(folder);
      return read(folder);
    }, UNAVAILABLE),
  );

  handle("read-folder", (folder) =>
    report(async () => {
      if (!absoluteFolder(folder) || !(await allowed(folder))) return INVALID;
      return read(folder);
    }, UNAVAILABLE),
  );

  handle("add-repository", (folder, configPath) =>
    report(async (): Promise<AddRepositoryResult> => {
      if (
        !absoluteFolder(folder) ||
        typeof configPath !== "string" ||
        !(await allowed(folder))
      )
        return INVALID;
      const found = await repositories.readFolder(folder);
      if (!found) return { status: "not-repository", folder };
      if (!found.configurations.includes(configPath))
        return {
          status: "configuration-missing",
          configurations: found.configurations,
        };
      const repository = await repositories.add({
        folder: found.repositoryFolder,
        configPath,
      });
      const id = checkoutId(found.realRoot, repository.configPath);
      return {
        status: "added",
        repository: view(repository),
        checkoutId:
          repository.checkouts.find((checkout) => checkout.id === id)?.id ??
          null,
      };
    }, UNAVAILABLE),
  );

  handle("open", (id) =>
    report(
      () => (isCheckoutId(id) ? hosts.open(id) : Promise.resolve(null)),
      null,
    ),
  );
  handle("retry", (id) =>
    report(
      () => (isCheckoutId(id) ? hosts.retry(id) : Promise.resolve(null)),
      null,
    ),
  );
  handle("check-for-updates", () =>
    report(async () => {
      const updates = dependencies.updates();
      if (!updates?.available) return false;
      await updates.check();
      return true;
    }, false),
  );
}
