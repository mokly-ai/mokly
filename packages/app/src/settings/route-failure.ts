import type { ApiError } from "../api/errors";
import type { Resource } from "../data/use-resource";
import type { SessionState } from "../session/context";

import type { SettingsScope } from "./scope";

/** A failed read of a durable settings route, and how to read it again. */
export interface RouteFailure {
  error: ApiError;
  retry: () => void;
}

/**
 * The one failure of a durable settings route, which the full-screen layer and
 * the dialog's wait both draw as “Settings couldn’t load” with one Try again.
 * The route reads the session, then its scope and then, on a wide surface, the
 * page to hand over to, so at most one of the three has failed at a time. Each
 * brings the retry that repeats that read alone.
 */
export function routeFailure(
  session: { state: SessionState; reload: () => Promise<void> },
  scope: { state: Resource<SettingsScope>; reload: () => void },
  home: RouteFailure | undefined,
): RouteFailure | undefined {
  if (session.state.status === "error")
    return {
      error: session.state.error,
      retry: () => void session.reload(),
    };
  if (scope.state.status === "error")
    return { error: scope.state.error, retry: scope.reload };
  return home;
}
