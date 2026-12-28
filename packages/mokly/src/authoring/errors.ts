import { getCallSites } from "node:util";

import { SidecarError, detail } from "../sidecar/errors.js";

export class AuthoringError extends Error {}

interface Raised {
  first?: SidecarError | AuthoringError;
}

/**
 * The record of the render that runs now. A render is synchronous, so this
 * covers all of its work, also a listener that has its own async context.
 */
let raised: Raised | undefined;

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
    if (raised && !raised.first && !inComponentTrace()) raised.first = failure;
    throw failure;
  }
}

/**
 * Fail a synchronous render with the first error of Mokly's own code in it,
 * also when React or the author's code caught that error.
 */
export function failOnAuthoringErrors<T>(render: () => T): T {
  const outer = raised;
  const record: Raised = {};
  let result: T;
  raised = record;
  try {
    result = render();
  } catch (error) {
    throw record.first ?? error;
  } finally {
    raised = outer;
  }
  if (record.first) throw record.first;
  return result;
}
