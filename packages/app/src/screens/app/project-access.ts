import type { ApiError } from "../../api/errors";
import type { Session } from "../../api/types";
import type { WaitingIdentity } from "../account/account-shell";

/**
 * Whether a project's answer closes the project to this reader. The API
 * answers a private and a missing project alike, so the route learns nothing
 * about which it is. A refused credential closes it only to a signed-out
 * reader, whom sign in gives a new one.
 */
export function closesProject(
  error: ApiError,
  session: Session | undefined,
): boolean {
  return (
    error.reason === "not-found" ||
    error.reason === "permission-denied" ||
    (session === undefined && error.signedOut)
  );
}

/** Who the header of a route's wait names, once the session read answered. */
export function readerIdentity(session: Session | undefined): WaitingIdentity {
  return session ? { kind: "signed-in", user: session.user } : { kind: "none" };
}
