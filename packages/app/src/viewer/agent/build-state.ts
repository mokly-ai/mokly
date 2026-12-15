import type {
  BuildStateV1,
  FailedRebuild,
  Rebuild,
  RebuildState,
} from "@mokly/model";

import { isFields, isList, isOneOf } from "../../api/data-checks";
import type { Every, Fields } from "../../api/data-checks";
import type { AgentWatchSchedule } from "../../data/agent-reader";
import type { HostRead } from "../catalogue-source.web";

/**
 * Serve's build state on the live stage, as `mokly-serve-build-state.md`
 * gives it: whether the newest rebuild failed, which the tag row says in
 * place of Live. The stage reads it through the live transport while it
 * shows the live screens.
 */

/** How often the stage reads the build state while the tab shows. */
export const buildStateIntervalMs = 10_000;

/** The two facts of the build state that the tag row reads. */
type RebuildFacts = Pick<BuildStateV1, "rebuild" | "failedRebuild">;

const rebuildStateValues = [
  "waiting",
  "running",
  "succeeded",
  "failed",
] as const satisfies readonly RebuildState[];
const rebuildStates: Every<RebuildState, typeof rebuildStateValues> =
  rebuildStateValues;

/** A rebuild's number: Serve counts its rebuilds from 1. */
function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** The newest rebuild, absent before the first one, or `false` if unreadable. */
function rebuildOf(value: unknown): Rebuild | undefined | false {
  if (value === undefined) return undefined;
  return isFields(value) &&
    isNumber(value.number) &&
    isOneOf(rebuildStates, value.state)
    ? { number: value.number, state: value.state }
    : false;
}

/** One error of a failed rebuild. */
function isDiagnostic(
  value: unknown,
): value is FailedRebuild["diagnostics"][number] {
  return (
    isFields(value) &&
    typeof value.code === "string" &&
    typeof value.text === "string"
  );
}

/** The failure of the newest finished rebuild, or `false` if unreadable. */
function failedRebuildOf(value: unknown): FailedRebuild | undefined | false {
  if (value === undefined) return undefined;
  return isFields(value) &&
    isNumber(value.number) &&
    isList(value.diagnostics) &&
    value.diagnostics.every(isDiagnostic)
    ? { number: value.number, diagnostics: [...value.diagnostics] }
    : false;
}

/**
 * The facts of a state of format version 1, which a reader checks first, or
 * nothing for another format or a fact that this build cannot read. A field
 * that this build does not know is left out.
 */
function parseBuildState(value: unknown): RebuildFacts | undefined {
  if (!isFields(value) || value.schemaVersion !== 1) return undefined;
  const state: Fields = value;
  const rebuild = rebuildOf(state.rebuild);
  const failedRebuild = failedRebuildOf(state.failedRebuild);
  if (rebuild === false || failedRebuild === false) return undefined;
  return {
    ...(rebuild === undefined ? {} : { rebuild }),
    ...(failedRebuild === undefined ? {} : { failedRebuild }),
  };
}

/**
 * Whether the tag row says Build failed: the newest finished rebuild failed,
 * and no rebuild waits or runs. Serve still serves the last good screens.
 */
function buildFailed({ rebuild, failedRebuild }: RebuildFacts): boolean {
  return (
    failedRebuild !== undefined &&
    rebuild?.state !== "waiting" &&
    rebuild?.state !== "running"
  );
}

/** Serve's build state on the live screens' origin. */
function buildStateUrl(origin: string): URL {
  return new URL("mokly-viewer/build.json", origin);
}

/**
 * Whether one read of serve's build state says that the newest rebuild
 * failed. A 404, from a serve without the route, a failed read and a state
 * that this build cannot read keep Live.
 */
export async function readBuildFailed(
  read: HostRead,
  origin: string,
  signal: AbortSignal,
): Promise<boolean> {
  try {
    const response = await read(buildStateUrl(origin), signal);
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      return false;
    }
    const facts = parseBuildState(await response.json());
    return facts !== undefined && buildFailed(facts);
  } catch {
    return false;
  }
}

/**
 * Read the build state at once, then every 10 seconds and on each return to
 * the tab, only while the tab shows, one read at a time, and give each
 * answer. Answers how to stop, which ends the read that runs.
 */
export function watchBuildState(
  read: (signal: AbortSignal) => Promise<boolean>,
  answer: (failed: boolean) => void,
  schedule: AgentWatchSchedule,
): () => void {
  const stopped = new AbortController();
  let reading = false;
  // Each source calls with no argument, so a browser event never reaches it.
  const ask = () => {
    if (reading || stopped.signal.aborted || !schedule.visible()) return;
    reading = true;
    void read(stopped.signal)
      .catch(() => false)
      .then((failed) => {
        reading = false;
        if (!stopped.signal.aborted) answer(failed);
      });
  };
  const stopTimer = schedule.every(() => ask(), buildStateIntervalMs);
  const stopVisible = schedule.onVisibilityChange(() => ask());
  ask();
  return () => {
    stopped.abort();
    stopTimer();
    stopVisible();
  };
}
