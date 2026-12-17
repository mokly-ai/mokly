import { isAbsolute } from "node:path";

import type { IpcMain } from "electron";

import { isCheckoutId } from "../../app/src/navigation/local-path.js";

import { requireDesktopFrame } from "./desktop-frame.js";
import { checkoutId } from "./git-reader.js";
import type { createHostSupervisor } from "./host-supervisor.js";
import type {
  AddRepositoryResult,
  DesktopLocalBridge,
  FolderRead,
  LocalCallMethod,
  LocalChannel,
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

type LocalHandlers<Method extends LocalCallMethod = LocalCallMethod> = {
  [Name in Method]: (
    ...args: unknown[]
  ) => ReturnType<DesktopLocalBridge[Name]>;
};

function registerHandlers<Method extends LocalCallMethod>(
  ipc: Pick<IpcMain, "handle">,
  handlers: LocalHandlers<Method>,
) {
  for (const method in handlers) {
    if (!Object.hasOwn(handlers, method)) continue;
    const channel: LocalChannel<Method> = `desktop-local:${method}`;
    ipc.handle(channel, (event, ...args: unknown[]) => {
      requireDesktopFrame(event);
      return handlers[method](...args);
    });
  }
}

export function installLocalBridge(
  ipc: Pick<IpcMain, "handle">,
  dependencies: LocalBridgeDependencies,
) {
  const { repositories, hosts, homeFolder, warn } = dependencies;
  const picked = new Set<string>();
  const view = async (repository: Repository): Promise<LocalRepository> => ({
    ...repository,
    checkouts: await Promise.all(
      repository.checkouts.map(async (checkout) => ({
        ...checkout,
        origin: await repositories.origin(checkout.folder),
        host: hosts.state(checkout.id),
      })),
    ),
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

  const handlers: LocalHandlers = {
    repositories: (): Promise<LocalRepositories> =>
      report(
        async () => ({
          homeFolder,
          repositories: await Promise.all(
            (await repositories.list()).map(view),
          ),
        }),
        { homeFolder, repositories: [] },
      ),
    chooseFolder: () =>
      report(async (): Promise<FolderRead> => {
        const folder = await dependencies.chooseFolder();
        if (folder === null) return { status: "cancelled" };
        if (!absoluteFolder(folder))
          throw new Error("The folder dialog did not return an absolute path");
        picked.add(folder);
        return read(folder);
      }, UNAVAILABLE),
    readFolder: (folder) =>
      report(async () => {
        if (!absoluteFolder(folder) || !(await allowed(folder))) return INVALID;
        return read(folder);
      }, UNAVAILABLE),
    addRepository: (folder, configPath) =>
      report(async (): Promise<AddRepositoryResult> => {
        if (
          !absoluteFolder(folder) ||
          typeof configPath !== "string" ||
          !(await allowed(folder))
        )
          return INVALID;
        const found = await repositories.readFolder(folder);
        if (!found) return { status: "not-repository", folder };
        // A kept repository keeps its saved path, which a worktree of an
        // older branch can lack, so only a new repository checks the path.
        const kept = await repositories.hasFolder(found.repositoryFolder);
        if (!kept && !found.configurations.includes(configPath))
          return {
            status: "configuration-missing",
            configurations: found.configurations,
          };
        // The store gives back a kept repository with its saved path.
        const repository = await repositories.add({
          folder: found.repositoryFolder,
          configPath,
        });
        const id = checkoutId(found.realRoot, repository.configPath);
        return {
          status: "added",
          repository: await view(repository),
          checkoutId:
            repository.checkouts.find((checkout) => checkout.id === id)?.id ??
            null,
        };
      }, UNAVAILABLE),
    open: (id) =>
      report(
        () => (isCheckoutId(id) ? hosts.open(id) : Promise.resolve(null)),
        null,
      ),
    retry: (id) =>
      report(
        () => (isCheckoutId(id) ? hosts.retry(id) : Promise.resolve(null)),
        null,
      ),
    checkForUpdates: () =>
      report(async () => {
        const updates = dependencies.updates();
        if (!updates?.available) return false;
        await updates.check();
        return true;
      }, false),
  };
  registerHandlers(ipc, handlers);
}
