import type { Build } from "../api/types";

import { buildActive } from "./build-state";

/** What the elapsed time of a build reads from. */
type ElapsedSource = Pick<Build, "state" | "startedAt" | "finishedAt">;

/**
 * What the card's reference line says of how long a build ran: no time, a
 * time that counts from an instant while the build works, or a final time in
 * milliseconds once it ends. The card ticks only for a live time.
 */
export type BuildElapsed =
  | { kind: "none" }
  | { kind: "live"; since: number }
  | { kind: "final"; elapsed: number };

/**
 * A build's time: live from `startedAt` while it is queued or running, and
 * final from `startedAt` to `finishedAt` once it ends. A build no worker
 * started has no time, and nor has an ended build with no `finishedAt`.
 */
export function buildElapsed(build: ElapsedSource): BuildElapsed {
  if (build.startedAt === null) return { kind: "none" };
  const started = Date.parse(build.startedAt);
  if (Number.isNaN(started)) return { kind: "none" };
  if (buildActive(build.state)) return { kind: "live", since: started };
  if (build.finishedAt === null) return { kind: "none" };
  const finished = Date.parse(build.finishedAt);
  if (Number.isNaN(finished)) return { kind: "none" };
  return { kind: "final", elapsed: Math.max(0, finished - started) };
}

/**
 * A live time at `now`. A server clock ahead of the reader's never makes the
 * time negative.
 */
export function liveElapsed(since: number, now: number): number {
  return Math.max(0, now - since);
}

/** Whole seconds in an elapsed time, rounded down. */
function wholeSeconds(elapsed: number): number {
  return Math.floor(elapsed / 1_000);
}

/** A number as two digits, for the minutes and seconds after a colon. */
function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

/** An elapsed time as the card reads it: `m:ss`, or `h:mm:ss` from one hour. */
export function elapsedText(elapsed: number): string {
  const total = wholeSeconds(elapsed);
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = twoDigits(total % 60);
  return hours > 0
    ? hours + ":" + twoDigits(minutes) + ":" + seconds
    : minutes + ":" + seconds;
}

/** An elapsed time as a duration a `time` element carries, such as `PT102S`. */
export function elapsedDuration(elapsed: number): string {
  return "PT" + wholeSeconds(elapsed) + "S";
}
