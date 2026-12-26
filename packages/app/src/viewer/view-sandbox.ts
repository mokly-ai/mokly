import { asApiError } from "../api/errors";
import type { ApiError } from "../api/errors";
import type { ViewSandbox } from "../data/view-sandboxes";

import type { Spent } from "./agent/state";

/**
 * What the stage shows of a reference's view sandbox, as
 * `viewer-chrome-live-stage.md` gives it: the start's steps until serve is
 * ready, then the live screens, or one card for a refused or failed start.
 */
export type ViewSandboxStage =
  /** The start runs, or the sandbox starts, resumes or starts again. */
  | { kind: "starting"; sandbox?: ViewSandbox }
  /** Serve is ready on the online link, or the link of a running sandbox is offline. */
  | { kind: "live"; sandbox: ViewSandbox }
  /** The sandbox ended before its screens were ready, or the start failed. */
  | { kind: "failed"; error?: ApiError }
  /** Mokly cannot reach the project's repository. */
  | { kind: "repository" }
  /** The workspace's session minutes are spent. */
  | { kind: "minutes"; spent: Spent };

/**
 * Whether the live screens can show: the sandbox runs, which a view sandbox
 * does only after its install, and serve is ready on its online link. Serve
 * can be ready before the install from the CLI of the template; Connect then
 * selects the CLI of the checkout again and replaces serve once when it
 * differs. No field of the read says that this selection ended, so the
 * install's end is the latest fact that the read gives.
 */
function serveReady({ sandbox }: ViewSandbox): boolean {
  const { state, link } = sandbox;
  return state === "running" && link?.online === true && link.serve === "ready";
}

/**
 * Whether live screens that show stay: the sandbox still runs and serve has
 * not stopped. Serve that starts again replaces itself after the CLI
 * selection, and an offline link comes back within about 90 seconds.
 */
function staysLive({ sandbox }: ViewSandbox): boolean {
  return sandbox.state === "running" && sandbox.link?.serve !== "stopped";
}

/**
 * The stage of one read of the view sandbox. The live screens show while
 * serve is ready, and they stay while the link of a running sandbox is
 * offline, because it comes back within about 90 seconds. A paused sandbox
 * waits for its resume, which the start route gives, and a lost one shows the
 * failed card, whose Try again starts it again. Over stored screens, `stored`
 * live screens whose serve stops or whose sandbox stops running fail, so the
 * stage shows the stored screens again and Props offers Try again.
 */
export function viewSandboxStage(
  answer: ViewSandbox,
  shown?: ViewSandboxStage,
  stored = false,
): ViewSandboxStage {
  if (serveReady(answer)) return { kind: "live", sandbox: answer };
  const { state } = answer.sandbox;
  if (shown?.kind === "live") {
    if (stored) {
      return staysLive(answer)
        ? { kind: "live", sandbox: answer }
        : { kind: "failed" };
    }
    if (state === "running") return { kind: "live", sandbox: answer };
  }
  if (state === "lost") return { kind: "failed" };
  return { kind: "starting", sandbox: answer };
}

/**
 * The stage of a start that the API refused: the minutes refusal with its
 * facts, the repository card for a repository that Mokly cannot reach, and
 * the failed card with the request's reference otherwise.
 */
export function refusedStage(caught: unknown): ViewSandboxStage {
  const error = asApiError(caught);
  if (error?.reason === "agent-minutes-spent") {
    const spent = error.dataFor("agent-minutes-spent");
    if (spent) return { kind: "minutes", spent };
  }
  if (error?.reason === "permission-denied") return { kind: "repository" };
  return error ? { kind: "failed", error } : { kind: "failed" };
}

/** Whether the sandbox waits for the start route: paused, so the open resumes it. */
export function needsResume(stage: ViewSandboxStage): boolean {
  return stage.kind === "starting" && stage.sandbox?.sandbox.state === "paused";
}

/** Whether a read ends the refusal of the last start: the sandbox starts or runs. */
export function startsOrRuns({ sandbox }: ViewSandbox): boolean {
  return sandbox.state === "starting" || sandbox.state === "running";
}

/** How long the next read waits without a socket: 3 seconds while it starts. */
export function readIntervalMs(stage: ViewSandboxStage): number {
  return stage.kind === "starting" && !needsResume(stage) ? 3_000 : 60_000;
}
