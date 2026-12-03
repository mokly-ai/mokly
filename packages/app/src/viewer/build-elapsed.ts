import type { Build } from "../api/types";

import { buildActive } from "./build-state";

/** What the elapsed time of a build reads from. */
type ElapsedSource = Pick<Build, "state" | "startedAt" | "finishedAt">;

/**
 * How long a build ran, in milliseconds, as the card's reference line says
 * it: from `startedAt` to `now` while the build is queued or running, and to
 * `finishedAt` once it ends. A build no worker started has no time, and nor
 * has an ended build with no `finishedAt`. A server clock ahead of the
 * reader's never makes the time negative.
 */
export function buildElapsed(
  build: ElapsedSource,
  now: number,
): number | undefined {
  if (build.startedAt === null) return undefined;
  const started = Date.parse(build.startedAt);
  const ended = buildActive(build.state)
    ? now
    : build.finishedAt === null
      ? NaN
      : Date.parse(build.finishedAt);
  if (Number.isNaN(started) || Number.isNaN(ended)) return undefined;
  return Math.max(0, ended - started);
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
