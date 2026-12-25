import type { ApiError } from "../api/errors";
import type {
  AgentBranch,
  Branch,
  Publication,
  PullRequest,
} from "../api/types";
import { readAgentBranchByName } from "../data/agent-branches";
import type { AgentBranchReads } from "../data/agent-branches";
import type { AgentDiscovery } from "../data/agent-discovery";
import { readReferenceRow } from "../data/publications";
import type {
  PagedItems,
  PublicationRef,
  ReferenceReads,
  listPublications,
  readyPublicationAt,
} from "../data/publications";

import { agentStageSource } from "./agent-stage";
import {
  branchTarget,
  missingOrError,
  projectFallback,
  publicationReference,
  referenceRow,
  withoutReady,
} from "./entry-parts";
import type { ReferenceRow } from "./reference-stage";
import type { ClosedPullRequestState } from "./resolution";
import type { ViewSandboxStage } from "./view-sandbox";

/** The branch that a project address shows. Another address gives none. */
type ProjectBranch = { reference?: PublicationRef };

/**
 * The stage of a reference with no ready publication, resolved while no
 * configuration answer said whether the deployment runs branch sandboxes.
 */
type UndecidedStage = {
  /** What the stage shows instead once an answer says that it does. */
  viewSandbox?: ViewSandboxEntry;
};

type PublicationEntry = ProjectBranch &
  UndecidedStage & {
    kind: "publication";
    publication: Publication;
  };

/** The stage shows the card of a reference with nothing to show. */
type UnpublishedEntry = UndecidedStage & {
  kind: "unpublished";
  reference?: PublicationRef;
  closed: ClosedPullRequestState | undefined;
  fork: boolean;
};

type BuildEntry = ProjectBranch &
  UndecidedStage & {
    kind: "build";
    buildId: string;
    route: boolean;
  };

/**
 * A project reader's view sandbox of a reference, or of one commit of it,
 * with no ready publication, and what the stage shows of it, which the view
 * sandbox's own reads follow.
 */
export type ViewSandboxEntry = {
  kind: "view-sandbox";
  reference: PublicationRef;
  /** The pinned commit, or null when the address read no observed head. */
  commit: string | null;
  sandbox: ViewSandboxStage;
  /** Start the view sandbox again after a refused or failed start. */
  onRetry?: () => void;
  /**
   * The stored screens of the pinned commit, which a prop edit made live and
   * which show again when serve stops.
   */
  stored?: Publication;
};

export type ReferenceEntry =
  PublicationEntry | UnpublishedEntry | BuildEntry | ViewSandboxEntry;

export type AgentBranchEntry = {
  kind: "agent-branch";
  branch: AgentBranch;
  stage: ReferenceEntry | { kind: "live" };
};

/** What the route resolved the address to, before any URL state is read. */
export type ViewerEntry =
  | { kind: "loading" }
  /** A ready publication's own address leads to its reference at its commit. */
  | { kind: "redirect"; ref: PublicationRef; commit: string }
  | UnpublishedEntry
  | PublicationEntry
  | AgentBranchEntry
  | ViewSandboxEntry
  /**
   * One build in the stage: the build address itself, or the build a
   * reference with nothing ready shows while it publishes or after it failed.
   */
  | BuildEntry
  /** Expired, deleted or on another project: the switcher is the way back. */
  | { kind: "missing" }
  | { kind: "error"; error: ApiError };

/** What the address named, in the order the resolution table reads it. */
export interface ViewerAddress {
  projectId: string;
  publicationId?: string;
  ref?: PublicationRef;
  /** The one commit of `ref` that the address names, a full lowercase SHA. */
  commit?: string;
  /** A build address names one build and no publication. */
  buildId?: string;
  /**
   * Whether the plan lets this project publish. While it does not, the Team
   * card stands for every reference with nothing ready that no running build,
   * closed card or fork card answers for, including an open pull request.
   */
  publishingAllowed: boolean;
  /**
   * Whether a reference with nothing ready shows the reader its view sandbox:
   * every project reader, where the deployment runs branch sandboxes. It is
   * undefined while no configuration answer says so, also after a failed read.
   */
  viewSandbox: boolean | undefined;
}

/**
 * The reads one entry makes. The viewer composes the API's own; a test
 * composes doubles and sees exactly what was read.
 */
export interface EntryReads extends ReferenceReads, AgentBranchReads {
  getPublication: (
    projectId: string,
    publicationId: string,
  ) => Promise<Publication>;
  everyBranch: (projectId: string) => Promise<PagedItems<Branch>>;
  listPublications: typeof listPublications;
  readyPublicationAt: typeof readyPublicationAt;
}

/**
 * The pull request list the route already read for the chrome, once that read
 * has settled: its rows, or nothing when the route read none or its read
 * failed. The entry uses those rows rather than listing them again.
 */
export type RoutePullRequests = () => Promise<
  PagedItems<PullRequest> | undefined
>;

/**
 * Resolve the newest stage available at the agent branch's address. `shown`
 * is the stage that the address shows now, which an offline link keeps.
 */
export async function resolveAgentEntry(
  address: ViewerAddress,
  branch: AgentBranch,
  reads: EntryReads,
  shown?: AgentBranchEntry["stage"],
): Promise<AgentBranchEntry> {
  const { projectId } = address;
  const live = agentStageSource(branch, shown);
  if (live.kind === "live")
    return { kind: "agent-branch", branch, stage: live };

  const reference = { kind: "branch", name: branch.name } as const;
  const row = await readReferenceRow(projectId, reference, reads, Infinity);
  const own = await branchTarget(projectId, row, reads);
  const startRef = { kind: "branch", name: branch.startBranch } as const;
  const start = own
    ? undefined
    : await branchTarget(
        projectId,
        await readReferenceRow(projectId, startRef, reads, Infinity),
        reads,
      );
  const source = agentStageSource(branch, shown, own, start);
  if (source.kind !== "unpublished") {
    return { kind: "agent-branch", branch, stage: source };
  }

  // An agent branch has a sandbox of its own, so it shows no view sandbox.
  const unshown = { ...address, viewSandbox: false };
  const stage = await withoutReady(unshown, reference, row, reads);
  return { kind: "agent-branch", branch, stage };
}

/** What a reference's own address shows, from the row that `readRow` reads. */
async function resolveReference(
  address: ViewerAddress,
  ref: PublicationRef,
  readRow: () => Promise<ReferenceRow | undefined>,
  reads: EntryReads,
  discovery: AgentDiscovery | undefined,
  target?: Publication,
): Promise<AgentBranchEntry | ReferenceEntry> {
  const { projectId } = address;
  const agentRead =
    ref.kind === "branch" && discovery
      ? readAgentBranchByName(discovery, projectId, ref.name, reads)
      : undefined;
  const rowRead = readRow();
  if (agentRead) {
    // The ordinary read can fail before discovery tells us if we need it.
    void rowRead.catch(() => undefined);
    const agent = await agentRead;
    if (agent) return resolveAgentEntry(address, agent, reads);
  }
  const row = await rowRead;
  if (row && row.latestPublicationId !== null) {
    const publication =
      target ??
      (await reads.getPublication(projectId, row.latestPublicationId));
    return { kind: "publication", publication };
  }
  return withoutReady(address, ref, row, reads);
}

/**
 * What a project address shows: its default branch, or the branch with the
 * newest ready publication while the default branch has none.
 */
async function resolveProject(
  address: ViewerAddress,
  reads: EntryReads,
  discovery: AgentDiscovery | undefined,
): Promise<ViewerEntry> {
  const { projectId } = address;
  const { items } = await reads.everyBranch(projectId);
  const [preferred, ...others] = items;
  const fallback =
    preferred?.latestPublicationId === null
      ? await projectFallback(projectId, others, reads)
      : undefined;
  // The default branch is first: with nothing ready anywhere, it is shown.
  const row = fallback?.row ?? preferred;
  if (!row) return withoutReady(address, undefined, undefined, reads);
  const reference = { kind: "branch", name: row.name } as const;
  const entry = await resolveReference(
    address,
    reference,
    async () => row,
    reads,
    discovery,
    fallback?.publication,
  );
  return entry.kind === "publication" || entry.kind === "build"
    ? { ...entry, reference }
    : entry;
}

/**
 * Turn one viewer address into what the stage shows, through the given reads.
 * A project or a reference keeps its address and takes its ready target or
 * pins its view sandbox when it resolves. Publication and build addresses open the
 * record they name. A project or branch address looks for an agent branch only
 * with `discovery`, the leave of a deployment that runs branch sandboxes;
 * without it the address reads only the ordinary branch row.
 */
export async function resolveEntry(
  address: ViewerAddress,
  reads: EntryReads,
  routePulls: RoutePullRequests,
  discovery: AgentDiscovery | undefined,
): Promise<ViewerEntry> {
  const { projectId, publicationId, ref, buildId } = address;
  if (buildId !== undefined) return { kind: "build", buildId, route: true };
  if (publicationId !== undefined) {
    try {
      const publication = await reads.getPublication(projectId, publicationId);
      // A publication's address leads to its reference at its commit.
      const at = publicationReference(publication);
      if (at && publication.headSha && publication.state === "ready")
        return { kind: "redirect", ref: at, commit: publication.headSha };
      return { kind: "publication", publication };
    } catch (caught) {
      return missingOrError(caught);
    }
  }
  if (ref !== undefined && address.commit !== undefined) {
    const ready = await reads.readyPublicationAt(projectId, address.commit);
    if (ready) return { kind: "publication", publication: ready };
    const row = await referenceRow(projectId, ref, reads, routePulls);
    return withoutReady(address, ref, row, reads);
  }
  if (ref === undefined) return resolveProject(address, reads, discovery);
  const readRow = () => referenceRow(projectId, ref, reads, routePulls);
  return resolveReference(address, ref, readRow, reads, discovery);
}
