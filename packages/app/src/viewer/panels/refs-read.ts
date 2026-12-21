import { discoveryAnswer, grantedDiscovery } from "../../data/agent-discovery";
import { useConfiguration } from "../../data/configuration-provider";
import type { PublicationRef } from "../../data/publications";
import { useResource } from "../../data/use-resource";

import { branchRows } from "./agent-rows";
import type { PanelRow } from "./panel-rows";
import { followed, readRefs, rowFor } from "./ref-rows";
import type { Refs } from "./ref-rows";

/** Where the reference rows lead from, and what the reader is on. */
export interface RefPlace {
  workspaceSlug: string;
  projectSlug: string;
  /** The reference the reader is on, whose row says Current. */
  current?: PublicationRef;
  /**
   * The reference that the address names, whose agent branch's row says
   * Current: a saved publication or a build of an agent branch is not the
   * branch's own address.
   */
  address?: PublicationRef;
  onFollow: (href: string) => void;
  /** Called as the reader follows an agent branch's row, with its name. */
  onFollowAgent?: (branch: string) => void;
}

/**
 * The read of every reference of the project, which the palette's Branches
 * and All share. The rows wait for the page's configuration answer, so that
 * agent branches never join a list that the reader already sees. Nothing is
 * read until `enabled`.
 */
export function useRefsRead(projectId: string, enabled = true) {
  const discovery = discoveryAnswer(useConfiguration());
  return useResource(
    () => readRefs(projectId, grantedDiscovery(discovery)),
    "viewer-refs:" + projectId + (discovery.kind === "on" ? "|agents" : ""),
    enabled && discovery.kind !== "pending",
  );
}

/**
 * The rows of the Branches group, agent branches among them, and of the Pull
 * requests group, each row that leads somewhere with the press that follows
 * it.
 */
export function refRows(
  refs: Refs | undefined,
  place: RefPlace,
): { branches: PanelRow[]; pullRequests: PanelRow[] } {
  const { workspaceSlug, projectSlug, current, onFollow } = place;
  return {
    branches: branchRows(refs?.branches ?? [], {
      workspaceSlug,
      projectSlug,
      current,
      address: place.address,
      follow: onFollow,
      onFollowAgent: place.onFollowAgent,
    }),
    pullRequests: (refs?.pullRequests ?? []).map((row) =>
      followed(rowFor(row, workspaceSlug, projectSlug, current), onFollow),
    ),
  };
}

/** The palette's read of the references, as `useRefsRead` gives it. */
export type RefsRead = ReturnType<typeof useRefsRead>;
