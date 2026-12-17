import type { ServeState } from "./generated/host/ServeState.js";

export type HostState =
  | { state: "stopped" }
  | { state: "cli-missing" }
  | { state: "cli-old"; floor: string; version: string }
  | { state: "cli-new"; version: string }
  | { state: "starting" }
  | {
      state: "running";
      version: string;
      serve: ServeState;
      branch: string | null;
    }
  | { state: "failed"; message: string | null };

export interface LocalCheckout {
  id: string;
  folder: string;
  branch: string | null;
  host: HostState;
}

export interface RepositoryIdentity {
  host: string;
  owner: string;
  name: string;
}

export interface LocalRepository {
  folder: string;
  name: string;
  configPath: string;
  origin: RepositoryIdentity | null;
  checkouts: LocalCheckout[];
}

export interface LocalRepositories {
  homeFolder: string;
  repositories: LocalRepository[];
}

export type LocalFailure = { status: "invalid-arguments" | "unavailable" };

export type FolderRead =
  | { status: "cancelled" }
  | { status: "not-repository"; folder: string }
  | {
      status: "read";
      folder: string;
      repositoryFolder: string;
      name: string;
      configurations: string[];
    };

export type AddRepositoryResult =
  | { status: "added"; repository: LocalRepository; checkoutId: string | null }
  | { status: "configuration-missing"; configurations: string[] }
  | Extract<FolderRead, { status: "not-repository" }>
  | LocalFailure;

export interface DesktopLocalBridge {
  repositories(): Promise<LocalRepositories>;
  chooseFolder(): Promise<FolderRead | LocalFailure>;
  readFolder(folder: string): Promise<FolderRead | LocalFailure>;
  addRepository(
    folder: string,
    configPath: string,
  ): Promise<AddRepositoryResult>;
  open(checkoutId: string): Promise<HostState | null>;
  retry(checkoutId: string): Promise<HostState | null>;
  checkForUpdates(): Promise<boolean>;
  onHostState(
    listener: (checkoutId: string, state: HostState) => void,
  ): () => void;
}

export type LocalCallMethod = Exclude<keyof DesktopLocalBridge, "onHostState">;
export type LocalChannel<Method extends LocalCallMethod | "host-state"> =
  `desktop-local:${Method}`;

declare global {
  interface Window {
    moklyDesktop?: DesktopLocalBridge;
  }
}
