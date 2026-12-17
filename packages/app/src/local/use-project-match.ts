import type { ApiError } from "../api/errors";
import type { Project } from "../api/types";
import { useResource } from "../data/use-resource";
import { useSession } from "../session/context";

import { canonicalRepository } from "./project-match";
import type { ProjectMatchRepository } from "./project-match";
import { readProjectMatch } from "./project-match-read";

export type ProjectMatch =
  | { status: "reading" | "none" | "signed-out" }
  | { status: "matched"; project: Project }
  | { status: "offline"; retry: () => void }
  | { status: "failed"; error: ApiError; retry: () => void };

function failure(error: ApiError, retry: () => void): ProjectMatch {
  return error.code === "unavailable" && error.status === 0
    ? { status: "offline", retry }
    : { status: "failed", error, retry };
}

/** Read a repository's cloud project while the local switcher needs it. */
export function useProjectMatch(
  repository: ProjectMatchRepository,
  enabled = true,
): ProjectMatch {
  const { state: session, reload: reloadSession } = useSession();
  const reader =
    session.status === "signed-in" ? session.session.user.id : null;
  const identity = repository.origin && canonicalRepository(repository.origin);
  const key = JSON.stringify([reader, identity, repository.configPath]);
  const { state, reload } = useResource(
    () => readProjectMatch(repository),
    key,
    enabled && reader !== null && identity !== null,
  );

  switch (session.status) {
    case "loading":
      return { status: "reading" };
    case "signed-out":
      return { status: "signed-out" };
    case "error":
      return failure(session.error, reloadSession);
    case "signed-in":
      if (identity === null) return { status: "none" };
      if (state.status === "loading") return { status: "reading" };
      if (state.status === "error") return failure(state.error, reload);
      return state.value === null
        ? { status: "none" }
        : { status: "matched", project: state.value };
  }
}
