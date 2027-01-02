import { getCallSites } from "node:util";

import { SidecarError, detail } from "../sidecar/errors.js";

import type { AuthoringRuntime, RenderSession } from "./runtime.js";

export class AuthoringError extends Error {}

/** One synchronous render: its session and its first error of Mokly's own code. */
interface RunningRender {
  runtime: AuthoringRuntime;
  session: RenderSession;
  first?: SidecarError | AuthoringError;
  /** The render that runs this one inside it. */
  outer: RunningRender | undefined;
}

/**
 * The render that runs now. A render is synchronous, so this covers all of its
 * work, also a listener that has its own async context.
 */
let running: RunningRender | undefined;

/** The session of the closest running render of a runtime. */
export function runningSession(
  runtime: AuthoringRuntime,
): RenderSession | undefined {
  let render = running;
  while (render && render.runtime !== runtime) render = render.outer;
  return render?.session;
}

/** Ends the error of a helper that no render of its own compile runs. */
export const earlierCompileHint =
  "; the code can belong to an earlier compile, so remove its event listener when the module runs again";

/** Whether a render of another compile runs the code of this runtime's compile. */
export function runsInAnotherCompile({ compile }: AuthoringRuntime): boolean {
  return !!compile && !!running && running.runtime.compile !== compile;
}

/**
 * Whether React calls a component again, without props or hooks, only to name it
 * in the trace of another error. React names the caller for its own trace.
 */
function inComponentTrace(): boolean {
  return getCallSites(200).some(
    ({ functionName }) => functionName === "DetermineComponentFrameRoot",
  );
}

/**
 * Mark each error of `body` as one of Mokly's own code, which fails the render.
 * Read an author's props before `body`: a getter's error is the author's own.
 */
export function withAuthoringErrors<T>(body: () => T): T {
  try {
    return body();
  } catch (error) {
    const failure =
      error instanceof SidecarError || error instanceof AuthoringError
        ? error
        : new AuthoringError(detail(error), { cause: error });
    if (running && !running.first && !inComponentTrace())
      running.first = failure;
    throw failure;
  }
}

/**
 * Fail a synchronous render with the first error of Mokly's own code in it,
 * also when React or the author's code caught that error.
 */
export function failOnAuthoringErrors<T>(
  render: () => T,
  owner: Pick<RunningRender, "runtime" | "session">,
): T {
  const outer = running;
  const record: RunningRender = { ...owner, outer };
  let result: T;
  running = record;
  try {
    result = render();
  } catch (error) {
    throw record.first ?? error;
  } finally {
    running = outer;
  }
  if (record.first) throw record.first;
  return result;
}
