import type { Branch, Publication, PullRequest } from "../api/types";
import type { PublicationRef } from "../data/publications";

import type { ViewerStatus } from "./host";

/** How a reference reads: what its newest attempt did. */
export type PublicationState = "ready" | "publishing" | "failed" | "none";

/**
 * What one publication's lifecycle state means to a reader. A reference row's
 * newest attempt carries the same lifecycle field as the publication itself, so
 * one reading serves the chrome and the command palette alike.
 */
export function publicationState(publication: {
  state: Publication["state"];
}): PublicationState {
  if (publication.state === "ready") return "ready";
  if (publication.state === "failed") return "failed";
  if (publication.state === "expired") return "none";
  return "publishing";
}

/**
 * What the stage can do with the publication the route resolved. Only a ready,
 * unexpired publication carries a catalogue; an attempt still being admitted is
 * a named pending operation, and everything else is unavailable, so the stage
 * never claims a catalogue that is not there.
 */
export function stageStatus(publication: Publication): ViewerStatus {
  if (publication.state === "ready" && publication.catalogueUrl) return "ready";
  if (publication.state === "uploading" || publication.state === "validating") {
    return "loading";
  }
  return "unavailable";
}

/** The seven characters of a head SHA a reader recognizes it by. */
export function shortSha(sha: string | null): string | undefined {
  return sha ? sha.slice(0, 7) : undefined;
}

/** A format for the days of this year, and the same one with the year. */
function dateFormats(clock: Intl.DateTimeFormatOptions) {
  const day = { day: "numeric", month: "short", ...clock } as const;
  return {
    thisYear: new Intl.DateTimeFormat(undefined, day),
    otherYear: new Intl.DateTimeFormat(undefined, { ...day, year: "numeric" }),
  };
}

const dayFormats = dateFormats({});
const momentFormats = dateFormats({ hour: "2-digit", minute: "2-digit" });
/** The year in the reader's own calendar, which can differ from the Gregorian. */
const calendarYear = new Intl.DateTimeFormat(undefined, { year: "numeric" });

/** Write a time with its year, unless that is the reader's year at `now`. */
function dated(
  formats: ReturnType<typeof dateFormats>,
  at: string,
  now: Date,
): string {
  const time = new Date(at);
  const sameYear = calendarYear.format(time) === calendarYear.format(now);
  return (sameYear ? formats.thisYear : formats.otherYear).format(time);
}

/** The day of a time, as a History day group names an older day. */
export function publishedDay(at: string, now: Date): string {
  return dated(dayFormats, at, now);
}

/** The minute of a time, as History's pinned row names it. */
export function publishedMoment(at: string, now: Date): string {
  return dated(momentFormats, at, now);
}

/** The newest attempt on one branch, whatever it did, or nothing. */
export function newestForBranch(
  publications: readonly Publication[],
  branch: string,
): Publication | undefined {
  return publications.find((entry) => entry.branch === branch);
}

/** One publication out of a page the viewer already read. */
export function byId(
  publications: readonly Publication[],
  id: string | null,
): Publication | undefined {
  return id === null
    ? undefined
    : publications.find((entry) => entry.id === id);
}

/**
 * How a pull request closed: without merging, or merged. An open pull request
 * has not closed, and a branch never closes.
 */
export type ClosedPullRequestState = Extract<
  PullRequest["state"],
  "closed" | "merged"
>;

/**
 * How a reference's own row says its pull request closed, if it has. A closed
 * pull request gets no new build, so once no build of it is still queued or
 * running, the stage names how it closed in place of every way to publish it.
 * A branch row carries no state.
 */
export function closedState(
  row: Branch | PullRequest,
): ClosedPullRequestState | undefined {
  if (!("state" in row)) return undefined;
  return row.state === "closed" || row.state === "merged"
    ? row.state
    : undefined;
}

/**
 * Whether a reference's own row says its pull request comes from a fork. No
 * build ever runs for one, so the stage names the fact in place of every way
 * to publish it. A branch row carries no such fact.
 */
export function fromFork(row: Branch | PullRequest): boolean {
  return "fork" in row && row.fork;
}

/**
 * The compact bar's name for a reference: a pull request's number, or the
 * last segment of a branch.
 */
export function compactName(label: string): string {
  const slash = label.lastIndexOf("/");
  const space = label.indexOf(" ");
  if (label.startsWith("#") && space > 0) return label.slice(0, space);
  return slash >= 0 ? label.slice(slash + 1) : label;
}

/**
 * Whether the upload of a publication named the reference that the address
 * names. A reference also shows the publication that another reference
 * uploaded for the same commit. An address that names no reference takes the
 * publication's own.
 */
export function uploadedFor(
  publication: Publication,
  ref: PublicationRef | undefined,
): boolean {
  if (ref === undefined) return true;
  return ref.kind === "branch"
    ? publication.branch === ref.name
    : publication.pullRequest?.number === ref.number;
}

/** What the chrome calls the reference the reader is inside. */
export function refLabel(ref: PublicationRef): string {
  return ref.kind === "branch" ? ref.name : "#" + ref.number;
}

/**
 * The reference one publication belongs to, so a publication opened by its own
 * link still names the branch that produced it in the chrome and in history.
 */
export function refOf(publication: Publication): PublicationRef | undefined {
  return publication.branch
    ? { kind: "branch", name: publication.branch }
    : undefined;
}
