import { useMemo } from "react";

import { catalogueReadiness } from "../../viewer/catalogue-readiness";
import { commentEntries } from "../../viewer/comments/entries";
import type { CommentEntriesRead } from "../../viewer/comments/entries";

import type { ViewerCatalogue } from "./viewer-catalogue";

/** An installed index takes precedence over a pending or failed replacement. */
export function useCommentEntries(
  catalogue: ViewerCatalogue,
): CommentEntriesRead {
  const index = catalogue.source?.installed?.snapshot.index;
  const entries = useMemo(
    () => (index === undefined ? undefined : commentEntries(index)),
    [index],
  );
  if (entries !== undefined) return { status: "ready", entries };
  if (catalogue.source?.failed) return { status: "failed" };
  const readiness = catalogueReadiness(catalogue.access.state, catalogue.state);
  return {
    status:
      readiness.kind === "opening" || readiness.kind === "ready"
        ? "pending"
        : "failed",
  };
}
