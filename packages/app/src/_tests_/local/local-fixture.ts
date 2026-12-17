import type {
  DesktopLocalBridge,
  HostState,
  LocalRepositories,
} from "../../../../desktop/src/local-bridge";

export const checkoutId = "0123456789abcdef";

export function localSnapshot(
  host: HostState,
  homeFolder = "/reader",
): LocalRepositories {
  return {
    homeFolder,
    repositories: [
      {
        folder: "/git/main",
        name: "My repository",
        configPath: "mokly.config.json",
        checkouts: [
          {
            id: checkoutId,
            folder: "/git/main",
            branch: "main",
            origin: null,
            host,
          },
        ],
      },
    ],
  };
}

export function localBridge(overrides: Partial<DesktopLocalBridge> = {}) {
  const listeners = new Set<Parameters<DesktopLocalBridge["onHostState"]>[0]>();
  const bridge: DesktopLocalBridge = {
    repositories: async () => localSnapshot({ state: "stopped" }),
    chooseFolder: async () => ({ status: "cancelled" }),
    readFolder: async () => ({ status: "unavailable" }),
    addRepository: async () => ({ status: "unavailable" }),
    open: async () => ({ state: "starting" }),
    retry: async () => null,
    checkForUpdates: async () => false,
    onHostState(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    ...overrides,
  };
  return {
    bridge,
    emit(id: string, state: HostState) {
      for (const listener of listeners) listener(id, state);
    },
  };
}
