import { asApiError } from "../api/errors";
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
  newestReadyPublication,
  readyPublicationAt,
} from "../data/publications";

import { agentStageSource } from "./agent-stage";
import { publicationReference, withoutReady } from "./entry-parts";
import type { ReferenceRow } from "./reference-stage";
import { standalonePublication } from "./resolution";
import type { ClosedPullRequestState } from "./resolution";
import type { ViewSandboxStage } from "./view-sandbox";

type PublicationEntry = { kind: "publication"; publication: Publication };

/** The stage shows the card of a reference with nothing to show. */
type UnpublishedEntry = {
  kind: "unpublished";
  reference?: PublicationRef;
  closed: ClosedPullRequestState | undefined;
  fork: boolean;
};

type BuildEntry = { kind: "build"; buildId: string; route: boolean };

/**
 * A project reader's view sandbox of a reference, or of one commit of it,
 * with no ready publication, and what the stage shows of it, which the view
 * sandbox's own reads follow.
 */
export type ViewSandboxEntry = {
  kind: "view-sandbox";
  reference: PublicationRef;
  /** The pinned commit, or null for a view sandbox that follows the head. */
  commit: string | null;
  sandbox: ViewSandboxStage;
  /** Start the view sandbox again after a refused or failed start. */
  onRetry?: () => void;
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
  /**
   * The address leads to another: a standalone address to its branch, and a
   * ready publication's own address to its reference at its commit.
   */
  | { kind: "redirect"; ref: PublicationRef; commit?: string }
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
   * every project reader, where the deployment runs branch sandboxes.
   */
  viewSandbox: boolean;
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
  newestReadyPublication: typeof newestReadyPublication;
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
 * A publication the reader cannot open is the same answer as one that never
 * existed, so the address ends at the switcher rather than disclosing which.
 */
function missingOrError(caught: unknown): ViewerEntry {
  const error = asApiError(caught);
  if (
    error &&
    (error.reason === "not-found" || error.reason === "permission-denied")
  ) {
    return { kind: "missing" };
  }
  return error ? { kind: "error", error } : { kind: "missing" };
}

/**
 * The row one reference alias names, from the list that carries its state. A
 * pull request's row comes from the list the route already read, even when
 * that list holds no row for it; the entry lists pull requests itself only
 * when the route has not read them. The route reads no branch list.
 */
async function referenceRow(
  projectId: string,
  ref: PublicationRef,
  reads: EntryReads,
  routePulls: RoutePullRequests,
): Promise<ReferenceRow | undefined> {
  if (ref.kind === "pull-request") {
    const pulls = await routePulls();
    if (pulls !== undefined) {
      return pulls.items.find((pull) => pull.number === ref.number);
    }
  }
  return readReferenceRow(projectId, ref, reads);
}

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

  const [own, start] = await Promise.all([
    reads.newestReadyPublication(projectId, branch.name),
    reads.newestReadyPublication(projectId, branch.startBranch),
  ]);
  const source = agentStageSource(branch, shown, own, start);
  if (source.kind !== "unpublished") {
    return { kind: "agent-branch", branch, stage: source };
  }

  const reference = { kind: "branch", name: branch.name } as const;
  const row = await readReferenceRow(projectId, reference, reads, Infinity);
  // An agent branch has a sandbox of its own, so it shows no view sandbox.
  const unshown = { ...address, viewSandbox: false };
  const stage = await withoutReady(unshown, reference, row, reads);
  return { kind: "agent-branch", branch, stage };
}

/**
 * Turn one viewer address into what the stage shows, through the given reads.
 * A reference keeps its address and shows its newest ready publication, so
 * the address follows the reference as it moves. Only an address that names a
 * commit stays on that commit. A standalone address prefers the default branch.
 * Publication and build addresses open the record they name. A branch
 * address looks for an agent branch only with `discovery`, the leave of a
 * deployment that runs branch sandboxes; without it the address reads only
 * the ordinary branch row.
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
    const ready = await reads.readyPublicationAt(
      projectId,
      ref,
      address.commit,
    );
    if (ready) return { kind: "publication", publication: ready };
    const row = await referenceRow(projectId, ref, reads, routePulls);
    return withoutReady(address, ref, row, reads);
  }
  if (ref !== undefined) {
    const agentRead =
      ref.kind === "branch" && discovery
        ? readAgentBranchByName(discovery, projectId, ref.name, reads)
        : undefined;
    const rowRead = referenceRow(projectId, ref, reads, routePulls);
    if (agentRead) {
      // The ordinary read can fail before discovery tells us if we need it.
      void rowRead.catch(() => undefined);
      const agent = await agentRead;
      if (agent) return resolveAgentEntry(address, agent, reads);
    }
    const row = await rowRead;
    if (row && row.latestPublicationId !== null) {
      const publication = await reads.getPublication(
        projectId,
        row.latestPublicationId,
      );
      return { kind: "publication", publication };
    }
    return withoutReady(address, ref, row, reads);
  }
  const branches = await reads.everyBranch(projectId);
  const ready = standalonePublication(branches.items);
  const readyRow = branches.items.find(
    (branch) => branch.latestPublicationId === ready,
  );
  if (ready && readyRow) {
    return { kind: "redirect", ref: { kind: "branch", name: readyRow.name } };
  }
  // The default branch is first: with nothing ready anywhere, it is the
  // reference the standalone entry offers to publish.
  const preferred = branches.items[0];
  return withoutReady(
    address,
    preferred ? { kind: "branch", name: preferred.name } : undefined,
    preferred,
    reads,
  );
}
