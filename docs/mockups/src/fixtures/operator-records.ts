import { githubAccounts, sample, workspace } from "./product";
import { billing, membership, unnamedMember } from "./product-states";

/**
 * The records the operator section lists and opens: users and workspaces
 * across every tenant. Mockup data only. Cal is the operator who reads them,
 * so no record the drawings open is his: Sam's account and the Mokly Team
 * workspace are the subjects. A record names a person by their address,
 * because the operator reads accounts, not display names.
 */

/**
 * What a last-active date reads for an account with none: one that has not
 * used a session since Mokly began to record the day.
 */
export const notRecorded = "Not recorded";

/** One row of the users list. */
export interface OperatorUserRow {
  id: string;
  email: string;
  /** The GitHub login, when the account connected GitHub. */
  github?: string;
  joined: string;
  /**
   * The last day the account was active, as a relative time and as its
   * exact date; absent when none is recorded.
   */
  active?: { ago: string; date: string };
  workspaces: number;
}

/** The newest users first, as the list's first page shows them. */
export const operatorUsers: readonly OperatorUserRow[] = [
  {
    id: "riley",
    email: membership.inviting,
    joined: "15 Sep 2026",
    active: { ago: "Today", date: "15 Sep 2026" },
    workspaces: 0,
  },
  {
    id: "sam",
    email: "sam@example.com",
    github: "samokafor",
    joined: "2 Sep 2026",
    workspaces: 1,
  },
  {
    id: "jordan",
    email: unnamedMember.email,
    github: "jmccallister",
    joined: "28 Aug 2026",
    active: { ago: "4 days ago", date: "11 Sep 2026" },
    workspaces: 1,
  },
  {
    id: "priya",
    email: "priya@northwind.example",
    github: "priyanair",
    joined: "19 Aug 2026",
    active: { ago: "Yesterday", date: "14 Sep 2026" },
    workspaces: 1,
  },
  {
    id: "alex",
    email: "alex@example.com",
    github: "alexrivera",
    joined: "4 Mar 2026",
    active: { ago: "2 days ago", date: "13 Sep 2026" },
    workspaces: 1,
  },
  {
    id: "cal",
    email: sample.viewer.email,
    github: githubAccounts[1].name,
    joined: "2 Mar 2026",
    active: { ago: "Today", date: "15 Sep 2026" },
    workspaces: 2,
  },
];

/** What the search field holds when a search matches no account. */
export const unmatchedUserSearch = "morgan@";

/** One membership or grant a user detail lists, with where its row leads. */
export interface OperatorMembership {
  id: string;
  name: string;
  slug: string;
  plan: string;
  role: string;
}

/**
 * Sam's account, which the user detail opens. Sam last used a session before
 * Mokly began to record the day, so the account has no last-active date.
 */
export const operatorUser = {
  email: "sam@example.com",
  github: "samokafor",
  joined: "2 Sep 2026",
  active: notRecorded,
  sessions: "1",
  workspaces: [
    {
      id: "fieldnotes",
      name: "Fieldnotes",
      slug: "fieldnotes",
      plan: billing.free,
      role: "Owner",
    },
  ],
  /** Sam reviews Mokly Cloud through a grant, not as a workspace member. */
  grants: [
    {
      id: "mokly-cloud",
      name: sample.workspace + " / " + sample.project,
      slug: workspace.slug,
      plan: billing.plan,
      role: "Reviewer",
    },
  ],
} as const;

/** Riley signed up today and has not joined or created a workspace yet. */
export const operatorNewUser = {
  email: membership.inviting,
  joined: "15 Sep 2026",
  active: "15 Sep 2026",
  sessions: "1",
} as const;

/** One row of the workspaces list. */
export interface OperatorWorkspaceRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  members: number;
  projects: number;
  created: string;
}

/** The newest workspaces first, as the list's first page shows them. */
export const operatorWorkspaces: readonly OperatorWorkspaceRow[] = [
  {
    id: "fieldnotes",
    name: "Fieldnotes",
    slug: "fieldnotes",
    plan: billing.free,
    members: 1,
    projects: 0,
    created: "3 Sep 2026",
  },
  {
    id: "readable",
    name: "Readable Rename Workspace With A Long Display Name",
    slug: "readable-rename",
    plan: billing.free,
    members: 2,
    projects: 0,
    created: "30 Aug 2026",
  },
  {
    id: "northwind",
    name: "Northwind Labs",
    slug: "northwind",
    plan: billing.plan,
    members: 12,
    projects: 9,
    created: "19 Aug 2026",
  },
  {
    id: "harbour",
    name: "Harbour Design",
    slug: "harbour",
    plan: billing.free,
    members: 2,
    projects: 1,
    created: "6 Jun 2026",
  },
  {
    id: "mokly-team",
    name: sample.workspace,
    slug: workspace.slug,
    plan: billing.plan,
    members: membership.active.length,
    projects: workspace.projects.length,
    created: "2 Mar 2026",
  },
];

/** What the search field holds when a search matches no workspace. */
export const unmatchedWorkspaceSearch = "orbit";
