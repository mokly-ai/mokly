import { AsyncLocalStorage } from "node:async_hooks";

import { SidecarError, detail } from "../sidecar/errors.js";

export class AuthoringError extends Error {}

interface Raised {
  first?: SidecarError | AuthoringError;
}

const raised = new AsyncLocalStorage<Raised>();

/**
 * Whether React calls a component again, without props or hooks, only to name it
 * in the trace of another error. React names the caller for its own trace.
 */
function inComponentTrace(): boolean {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = Infinity;
  try {
    return String(new Error().stack).includes("DetermineComponentFrameRoot");
  } finally {
    Error.stackTraceLimit = limit;
  }
}

/** Keep errors from Mokly's own render-time work fatal in a story. */
export function withAuthoringErrors<T>(body: () => T): T {
  try {
    return body();
  } catch (error) {
    const failure =
      error instanceof SidecarError || error instanceof AuthoringError
        ? error
        : new AuthoringError(detail(error), { cause: error });
    const record = raised.getStore();
    if (record && !record.first && !inComponentTrace()) record.first = failure;
    throw failure;
  }
}

/**
 * Fail a synchronous render with the first error of Mokly's own code in it,
 * also when React or the author's code caught that error.
 */
export function failOnAuthoringErrors<T>(render: () => T): T {
  const record: Raised = {};
  let result: T;
  try {
    result = raised.run(record, render);
  } catch (error) {
    throw record.first ?? error;
  }
  if (record.first) throw record.first;
  return result;
}
