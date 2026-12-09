import type { ReactNode } from "react";

import type { ApiError } from "../api/errors";
import { NotFoundScreen } from "../screens/app/not-found-screen";
import { RequireSession } from "../session/guard";

/**
 * One `/admin` route. A signed-out reader signs in and returns to the same
 * address, as on every product route. A signed-in reader who is not an
 * operator sees the app's not-found screen, so the section does not say that
 * it exists. While the session read runs, the route draws its own screen's
 * wait, because an operator is the reader who arrives here.
 */
export function OperatorRoute({
  waiting,
  children,
}: {
  /** The screen's own layout in its waiting form. */
  waiting: ReactNode;
  children: () => ReactNode;
}) {
  return (
    <RequireSession waiting={waiting}>
      {(session) => (session.operator ? children() : <NotFoundScreen />)}
    </RequireSession>
  );
}

/**
 * Whether a section read says the reader is no operator. Every operator read
 * answers `not-found` to a reader who is not one, so a list or the overview
 * that answers it means the operator list changed since the session read.
 */
export function refusedOperator(error: ApiError): boolean {
  return error.reason === "not-found";
}

/**
 * Whether a record read says the record is unknown. The read takes only the
 * record's ID, so an ID that is not a UUID, which the API refuses as
 * `validation-failed`, names no record either.
 */
export function unknownRecord(error: ApiError): boolean {
  return error.reason === "not-found" || error.reason === "validation-failed";
}
