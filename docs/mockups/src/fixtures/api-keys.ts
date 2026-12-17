/**
 * The API keys, the signed-in apps and the OAuth approval that the account and
 * settings drawings show. Mockup data and copy; never live application data.
 */

import { workspace } from "./product";
import { areas, scopes } from "./scopes";
import type { Area, Scope } from "./scopes";

/** What a project key may hold: publishing and reading its own project. */
export const projectKeyScopes = [
  "publish",
  "publications:read",
  "projects:read",
  "builds:read",
  "builds:write",
] as const satisfies readonly Scope[];

/**
 * The areas a project key reaches. It reads its own project only, so its
 * projects area is named for one project.
 */
export const projectKeyAreas: readonly Area[] = areas
  .filter((area) => projectKeyScopes.some((scope) => scope === area.read))
  .map((area) =>
    area.read === "projects:read" ? { ...area, label: "Project" } : area,
  );

/** What a personal key may hold: every scope but making keys. */
export const personalKeyScopes: readonly Scope[] = scopes.filter(
  (scope) => scope !== "keys:write",
);

/** What the Mokly CLI asks for when `--scope` asks for nothing more. */
export const cliScopes = [
  "projects:read",
  "publications:read",
  "publish",
] as const satisfies readonly Scope[];

/** The ends a key's creator chooses from, and the one chosen at first. */
export const keyEnds = {
  choices: ["30 days", "90 days", "365 days", "Never"],
  chosen: "90 days",
} as const;

/** One API key as its pane lists it. */
export type ApiKey = {
  name: string;
  /** The start of the secret, which the list shows in place of the secret. */
  prefix: string;
  scopes: readonly Scope[];
  ends: string;
  used: string;
  /** The one project a personal key is limited to, when it is limited. */
  project?: string;
};

/**
 * A project's keys. The first came from the project's publishing token, so it
 * holds publishing alone and never ends.
 */
export const projectKeys = [
  {
    name: "GitHub Actions",
    prefix: "mkc_2600…",
    scopes: ["publish"],
    ends: "Never expires",
    used: "Last used 15 Sep",
  },
  {
    name: "Release workflow",
    prefix: "mkc_71b3…",
    scopes: ["publish", "publications:read", "builds:read"],
    ends: "Expires 13 Dec",
    used: "Not used yet",
  },
] as const satisfies readonly ApiKey[];

/** The names the reader gives a new project key and a new personal key. */
export const newKeyNames = {
  project: "Preview deploys",
  personal: "Local scripts",
} as const;

/** Cal's personal keys: one for every project, and one for one project. */
export const personalKeys = [
  {
    name: "Release script",
    prefix: "mkc_9a41…",
    scopes: cliScopes,
    ends: "Expires 9 Dec",
    used: "Last used 15 Sep",
  },
  {
    name: "Status page",
    prefix: "mkc_c07f…",
    scopes: ["projects:read", "builds:read"],
    ends: "Never expires",
    used: "Not used yet",
    project: workspace.projects[1].name,
  },
] as const satisfies readonly ApiKey[];

/** The known clients, by the names a person reads. */
export const clients = { cli: "Mokly CLI", desktop: "Mokly app" } as const;

/**
 * The device labels the clients send, each the computer's name: Cal's laptop,
 * where the CLI and the desktop app run, and a server whose browser-less CLI
 * signed in with a pasted code. A label names a device in a list and proves
 * nothing, so only Signed-in apps shows it.
 */
export const devices = { laptop: "cal-macbook", server: "build-box" } as const;

/** One signed-in app: one approval, with what it holds. */
export type Login = {
  client: string;
  device: string;
  scopes: readonly Scope[];
  used: string;
  /**
   * The desktop app's own sign-in, which the API marks as current when the
   * app asks with its token. A browser asks with its session, which is no
   * sign-in of this list, so the browser marks none.
   */
  current?: boolean;
};

/** Cal's signed-in apps, the most recently used first. */
export const logins = [
  {
    client: clients.cli,
    device: devices.laptop,
    scopes: cliScopes,
    used: "Last used today",
  },
  {
    client: clients.desktop,
    device: devices.laptop,
    scopes,
    used: "Last used today",
    current: true,
  },
  {
    client: clients.cli,
    device: devices.server,
    scopes: [...cliScopes, "builds:read"],
    used: "Last used 12 Sep",
  },
] as const satisfies readonly Login[];

/** A deliberately nonfunctional one-time key secret; never a credential. */
export const exampleKey = "mkc_example_not_a_credential";

/** A deliberately nonfunctional one-use sign-in code; never a credential. */
export const exampleCode = "example-code-not-a-credential";

/**
 * What a copy the browser refused says beside its control. Nothing was sent,
 * so there is no reference, and the reader is told how to copy by hand.
 */
export const copyRefused = {
  key: "Copying didn’t work here. Select the key above and copy it.",
  code: "Copying didn’t work here. Select the code above and copy it.",
  prompt: "Copying didn’t work here. Select the prompt above and copy it.",
} as const;
