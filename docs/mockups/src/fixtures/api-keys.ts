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

/**
 * What an outside app may hold: reading projects, publications and reviews, and
 * creating threads. The server drops every other scope that such an app asks
 * for. The drawn apps hold all four, so their approvals and their rows say these.
 */
export const outsideScopes = [
  "projects:read",
  "publications:read",
  "reviews:read",
  "threads:write",
] as const satisfies readonly Scope[];

/**
 * An app outside Mokly, which connects to the MCP endpoint by OAuth and names
 * itself. A web app sends the access to its own domain, and Mokly may have
 * checked it. An app on the person's computer sends it to a loopback address
 * or a custom scheme, which any program there can use, so it is never checked.
 * A custom scheme opens the app, so the browser keeps the page after the
 * answer.
 */
export type OutsideApp =
  | { name: string; host: string; verified: boolean }
  | { name: string; local: "loopback" | "custom-scheme" };

/** The outside apps that the drawings connect, by the names they give. */
export const outsideApps = {
  capy: { name: "Capy", host: "capy.ai", verified: false },
  claude: { name: "Claude", host: "claude.ai", verified: true },
  cursor: { name: "Cursor", local: "custom-scheme" },
} as const satisfies Record<string, OutsideApp>;

/**
 * The words for an outside app. Its own name proves nothing, so an app that
 * Mokly has not checked carries the badge beside it. A local app has no domain:
 * the approval page names the computer that the reader is on, and Signed-in
 * apps, which another computer can read, names a computer.
 */
export const outsideWords = {
  notVerified: "Not verified",
  onThisComputer: "An app on this computer",
  onAComputer: "An app on a computer",
} as const;

/** Whether an outside app is one that Mokly has checked. */
export function verified(app: OutsideApp): boolean {
  return "host" in app && app.verified;
}

/** One signed-in Mokly client: one approval, with what it holds. */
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

/**
 * One connected outside app: one approval, which keeps the name and the
 * domain that the app gave when the reader allowed it.
 */
export type OutsideLogin = {
  app: OutsideApp;
  scopes: readonly Scope[];
  used: string;
};

/** Cal's signed-in Mokly clients, the most recently used first. */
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

/** Cal's connected outside apps, the most recently used first. */
export const outsideLogins = [
  { app: outsideApps.claude, scopes: outsideScopes, used: "Last used today" },
  { app: outsideApps.capy, scopes: outsideScopes, used: "Last used 14 Sep" },
  { app: outsideApps.cursor, scopes: outsideScopes, used: "Last used 3 Sep" },
] as const satisfies readonly OutsideLogin[];

/**
 * Every row of Signed-in apps, the most recently used first: the Mokly
 * clients and the outside apps in one list.
 */
export const signedInApps: readonly (Login | OutsideLogin)[] = [
  logins[0],
  logins[1],
  outsideLogins[0],
  outsideLogins[1],
  logins[2],
  outsideLogins[2],
];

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
} as const;
