import type { Build } from "../api/types";

import type { ViewerEntry } from "./entry";

/**
 * The full SHA of the commit that the stage shows: the commit of its stored
 * render, of its build, or of its view sandbox, pinned or checked out. The
 * live screens of an agent branch have no commit, and neither has a stage
 * before its read answers.
 */
export function stageCommit(
  entry: ViewerEntry,
  build: Build | undefined,
): string | undefined {
  const stage = entry.kind === "agent-branch" ? entry.stage : entry;
  switch (stage.kind) {
    case "publication":
      return stage.publication.headSha ?? undefined;
    case "build":
      return build?.id === stage.buildId ? build.headSha : undefined;
    case "view-sandbox": {
      const { sandbox } = stage;
      const checkedOut =
        sandbox.kind === "starting" || sandbox.kind === "live"
          ? sandbox.sandbox?.headSha
          : undefined;
      return stage.commit ?? checkedOut ?? undefined;
    }
    default:
      return undefined;
  }
}
