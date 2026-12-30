import type { Publication, PullRequest } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { agentStageShows } from "../../viewer/agent-stage";
import { buildReference, buildReferenceLabel } from "../../viewer/build-state";
import type { BuildWatch } from "../../viewer/build-watch";
import type { ViewerEntry } from "../../viewer/entry";
import type { PillStatus } from "../../viewer/pill";
import {
  refLabel,
  refOf,
  shortSha,
  uploadedFor,
} from "../../viewer/resolution";
import type { ViewSandboxStage } from "../../viewer/view-sandbox";

/** The thread that the shown reference belongs to, as the pill names it. */
export interface ShownThread {
  title: string;
  /** The thread's branch, or the number of the pull request at its address. */
  reference: string;
}

/** What the chrome says about the reference and publication it is showing. */
export interface ChromeSubject {
  /** The thread of the reference, which names the page in its place. */
  thread?: ShownThread;
  /**
   * The reference's name, once the address or a read names it. While nothing
   * names it yet, the trigger draws its placeholder: a wait never names the
   * reference with a word of its own.
   */
  label?: string;
  publication?: Publication;
  /** The reference this entry belongs to, for history and the poll. */
  ref?: PublicationRef;
  /** Who opened the pull request, when the provider observation recorded it. */
  author?: string;
  pullRequestUrl?: string;
  unpublished: boolean;
  missing: boolean;
  resolving: boolean;
  /**
   * What the pill shows in place of a publication's short SHA: a build's
   * head, an agent branch's, which the decision that chose its stage gives,
   * or a view sandbox's head, so the pill names what the stage shows.
   */
  status?: PillStatus;
}

/**
 * The pull request the chrome names. Both the publication's own observation and
 * the one a pull request alias read carry the same four facts, so they become
 * one shape here and the chrome never asks which it was given.
 */
interface NamedPullRequest {
  number: number;
  title: string;
  author?: string;
  url: string;
}

/**
 * Which pull request produced what the stage is showing.
 *
 * The publication carries its own: a branch's address and a publication's
 * address name no pull request, so reading it from the address would leave them
 * unable to say which review they belong to. An alias that has not resolved to a
 * publication yet — and one whose pull request has never published — has only
 * the reference's own observation, which is what keeps that address named while
 * it waits. An address that shows the publication that another reference
 * uploaded for the same commit keeps its own name.
 */
function namedPullRequest(
  publication?: Publication,
  addressed?: PullRequest,
  ref?: PublicationRef,
): NamedPullRequest | undefined {
  const own = publication && uploadedFor(publication, ref);
  const observed = (own ? publication.pullRequest : null) ?? addressed;
  if (!observed) return undefined;
  return {
    number: observed.number,
    title: observed.title,
    // An observation older than author retention has none, and a name nobody
    // supplied is not a name to invent.
    author: observed.author ?? undefined,
    url: observed.url,
  };
}

/**
 * What the pill shows of a view sandbox: the short SHA of the head that it
 * checked out, and none before its first checkout or without a sandbox.
 */
function viewSandboxPill(stage: ViewSandboxStage): PillStatus {
  const sandbox =
    stage.kind === "live" || stage.kind === "starting"
      ? stage.sandbox
      : undefined;
  const sha = shortSha(sandbox?.headSha ?? null);
  return sha ? { sha } : {};
}

/**
 * The reference the chrome names. An address that names a pull request — or a
 * publication that came from one — says so; every other address takes the
 * branch that produced it, because the reference is what the reader recognizes
 * and the publication's own identity stays secondary to it.
 */
export function chromeSubject(input: {
  entry: ViewerEntry;
  publicationRef?: PublicationRef;
  publication?: Publication;
  pullRequest?: PullRequest;
  build?: BuildWatch;
}): ChromeSubject {
  const { entry, publicationRef, publication, pullRequest } = input;
  if (entry.kind === "build") {
    return buildSubject(entry.route, input.build, publicationRef, pullRequest);
  }
  if (entry.kind === "agent-branch") {
    const { name } = entry.branch;
    return {
      label: name,
      ref: { kind: "branch", name },
      unpublished: true,
      missing: false,
      resolving: false,
      status: agentStageShows(entry).pill,
    };
  }
  const ref = publicationRef ?? (publication && refOf(publication));
  const resolving = entry.kind === "loading" || entry.kind === "redirect";
  const pull = namedPullRequest(publication, pullRequest, publicationRef);
  const named = pull
    ? "#" + pull.number + " " + pull.title
    : ref
      ? refLabel(ref)
      : undefined;
  return {
    label: named ?? (resolving ? undefined : "This project"),
    publication,
    ref,
    author: pull?.author,
    pullRequestUrl: pull?.url,
    unpublished: entry.kind === "unpublished" || entry.kind === "view-sandbox",
    missing: entry.kind === "missing",
    resolving,
    ...(entry.kind === "view-sandbox"
      ? { status: viewSandboxPill(entry.sandbox) }
      : {}),
  };
}

/**
 * The chrome for a build in the stage. Once read, the build names its own
 * branch or pull request — with number, title and author — and the short SHA
 * of its head. Until then a build address names This build,
 * and a reference showing its build keeps the reference's own name.
 */
function buildSubject(
  route: boolean,
  watch: BuildWatch | undefined,
  publicationRef: PublicationRef | undefined,
  pullRequest: PullRequest | undefined,
): ChromeSubject {
  const frame = { unpublished: true, missing: false, resolving: false };
  if (watch?.status === "ready") {
    const { build } = watch;
    return {
      ...frame,
      label: buildReferenceLabel(build),
      ref: buildReference(build),
      author: build.pullRequest?.author ?? undefined,
      pullRequestUrl: build.pullRequest?.url,
      status: { sha: shortSha(build.headSha) },
    };
  }
  const pull = route ? undefined : namedPullRequest(undefined, pullRequest);
  const named = pull
    ? "#" + pull.number + " " + pull.title
    : !route && publicationRef
      ? refLabel(publicationRef)
      : undefined;
  return {
    ...frame,
    label: named ?? (route ? "This build" : undefined),
    ref: route ? undefined : publicationRef,
    author: pull?.author,
    pullRequestUrl: pull?.url,
    status: {},
  };
}
