import type { BuildState, FixtureBuild } from "./build-types";
import { builds, shortSha } from "./builds";
import { githubAccounts, sample, workspace } from "./product";
import { billing, membership } from "./product-states";
import { history, publication, pullRequest } from "./publications";

/**
 * The Mokly Team workspace as the operator's workspace detail reads it. Its
 * members, projects, GitHub accounts, seats, builds and publications are the
 * ones every other drawing shows, so the detail never disagrees with the
 * settings panes or the viewer. Mockup data only.
 */

/** What a build's result reads in the detail's table. */
const buildResults: Record<BuildState, string> = {
  queued: "Queued",
  running: "Running",
  published: "Published",
  failed: "Failed",
  "timed-out": "Timed out",
  superseded: "Superseded",
  cancelled: "Cancelled",
};

/** The branch or pull request a build ran for, as a table cell names it. */
function referenceName(build: FixtureBuild): string {
  return build.reference.kind === "branch"
    ? build.reference.name
    : build.reference.number;
}

/** One row of the recent builds table. */
function buildRow(id: string, build: FixtureBuild) {
  return {
    id,
    reference: referenceName(build),
    commit: shortSha(build),
    result: buildResults[build.state],
    time: build.time,
  };
}

/** The newest builds of the workspace's projects, newest first. */
const recentBuilds = [
  buildRow("running", builds.running),
  buildRow("published", builds.published),
  buildRow("failed", builds.failed),
  buildRow("timed-out", builds.timedOut),
  buildRow("infrastructure", builds.infrastructure),
];

/** The newest publications of the workspace's projects, newest first. */
const recentPublications = [
  {
    id: "pull-request",
    reference: pullRequest.number,
    commit: pullRequest.sha,
    result: "Ready",
    time: pullRequest.published.replace("Published ", ""),
  },
  ...history.map((record) => ({
    id: record.sha,
    reference: publication.branch,
    commit: record.sha,
    result: record.state === "failed" ? "Failed" : "Ready",
    time: record.time,
  })),
];

/** Mokly Team, a Team workspace whose subscription is active. */
export const operatorWorkspace = {
  name: sample.workspace,
  slug: workspace.slug,
  created: "2 Mar 2026",
  plan: billing.plan,
  subscription: "Active, renews " + billing.renews,
  editors: billing.editors.inUse,
  collaborators: billing.collaborators.inUse,
  /** The workspace's customer in the Stripe Dashboard. */
  stripe: "https://dashboard.stripe.com/customers/cus_mokly_team_example",
  members: membership.active.map((person) => ({
    id: person.email,
    email: person.email,
    role: person.role,
  })),
  projects: [
    {
      id: workspace.projects[0].id,
      name: workspace.projects[0].name,
      detail: workspace.projects[0].repository + " · " + sample.visibility,
      published: publication.published,
    },
    {
      id: workspace.projects[1].id,
      name: workspace.projects[1].name,
      detail: workspace.projects[1].repository + " · Public",
      published: "Published 14 Sep",
    },
  ],
  installations: githubAccounts.map((account) => ({
    id: account.name,
    name: account.name,
    kind: account.kind,
  })),
  builds: recentBuilds,
  publications: recentPublications,
} as const;

/** Sam's free workspace, which has no project, account or build yet. */
export const operatorNewWorkspace = {
  name: "Fieldnotes",
  slug: "fieldnotes",
  created: "3 Sep 2026",
  plan: billing.free,
  owner: { id: "sam", email: "sam@example.com", role: "Owner" },
} as const;
