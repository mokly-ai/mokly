import type { CatalogueReadModel } from "@mokly/model";

import type {
  Configuration,
  Project,
  Screen,
  Session,
  Workspace,
} from "../../../api/types";
import { thread } from "../../data/thread-fixtures";
import { branch, pullRequest } from "../fixtures";
import { historyEntry } from "../history-fixtures";
import { building } from "../stage-view-fixtures";

/*
 * What the API answers the panels of `phone-panels-page.tsx`: lists that are
 * longer than a phone, whose last row names itself.
 */

/** One row for each place in a long list, the last one named `Last`. */
function long<T>(row: (name: string, at: number) => T): T[] {
  return Array.from({ length: 20 }, (_, at) =>
    row(at === 19 ? "Last" : `Row ${at + 1}`, at),
  );
}

const page = (items: unknown[]) => ({ items, nextCursor: null });

export const reader = { id: "reader", name: "Jo" };

const configuration: Configuration = {
  agentLogins: true,
  branchSandboxes: true,
  billing: false,
  github: true,
  previewPassword: null,
  signUps: true,
  agentMessages: true,
  notice: null,
};

const session = {
  user: { ...reader, email: "jo@example.com" },
  csrfToken: "token",
  workspaceIds: ["workspace"],
} as unknown as Session;

const workspace: Workspace = {
  id: "workspace",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "team",
  githubInstallationState: "connected",
  version: 1,
};

const projects: Project[] = long((name, at) => ({
  ...building,
  id: at === 0 ? building.id : `project-${at}`,
  name: `${name} project`,
  slug: `project-${at}`,
}));

const screens: Screen[] = long((name, at) => ({
  path: `screen-${at}`,
  title: `${name} screen`,
  views: [{ viewport: "mobile", colorScheme: "light" }],
})) as unknown as Screen[];

const branches = long((name) =>
  branch(`${name.toLowerCase().replace(" ", "-")}-branch`, "p1"),
);

/** The answer of each route that a panel reads, by the end of its path. */
const answers: Readonly<Record<string, unknown>> = {
  configuration,
  session,
  workspaces: page([workspace]),
  projects: page(projects),
  installations: page([]),
  screens: page(screens),
  branches: page(branches),
  "pull-requests": page(
    long((name, at) => pullRequest({ number: 100 - at, title: name })),
  ),
  threads: page([]),
  "agent-branches": page([]),
  history: page(
    long((name, at) =>
      historyEntry({
        sha: at.toString(16).padStart(40, "0"),
        title: `${name} commit`,
        publicationId: `p${at}`,
        uploadId: `p${at}`,
      }),
    ),
  ),
  "start-branches": page(
    branches.map(({ name }) => ({
      name,
      default: false,
      committedAt: null,
      thread: null,
    })),
  ),
};

/** Answer a request of a panel, in place of the API. */
export function answer(url: string): Response {
  const end = new URL(url).pathname.split("/").at(-1) ?? "";
  return end in answers
    ? Response.json(answers[end])
    : new Response(null, { status: 500 });
}

export const threads = long((name, at) =>
  thread({
    id: `thread-${at}`,
    shortId: `thread${at}`,
    title: `${name} thread`,
    branch: `jo/thread-${at}`,
  }),
);

/** A catalogue of a long list of screens, made from the protocol's fixture. */
export function catalogue(from: CatalogueReadModel): CatalogueReadModel {
  const [screen] = from.screens;
  if (!screen) throw new Error("the catalogue fixture holds no screen");
  return {
    ...from,
    screens: long((name, at) => ({
      ...screen,
      path: `screen-${at}`,
      title: `${name} screen`,
    })),
  };
}
