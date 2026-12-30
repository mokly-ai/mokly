import { grantedDiscovery } from "../../data/agent-discovery";
import { useBranchSandboxes } from "../../data/branch-sandboxes";
import type { PublicationRef } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import { useSession } from "../../session/context";

import { branchRows } from "./agent-rows";
import { useKeptPaletteReads } from "./kept-reads";
import type { PanelRow } from "./panel-rows";
import { followed, readRefs, rowFor } from "./ref-rows";
import type { Refs } from "./ref-rows";
import type { ThreadPlace } from "./threads-read";

/** Where the reference rows lead from, and what the reader is on. */
export interface RefPlace {
  workspaceSlug: string;
  projectSlug: string;
  /** The reference the reader is on, whose row the keys start on. */
  current?: PublicationRef;
  /**
   * The reference that the address names without a commit, whose row says
   * Current: at one commit or a build, the row leads back to the reference.
   */
  address?: PublicationRef;
  /** The project's threads, for a reader who has them. */
  threads?: ThreadPlace;
  onFollow: (href: string) => void;
  /** Called as the reader opens a branch or a thread, with the branch. */
  onFollowAgent?: (branch: string) => void;
}

/**
 * The read of every reference of the project, which the palette's Threads
 * and All share. The rows wait for the page's configuration answer, so that
 * agent branches never join a list that the reader already sees. Nothing is
 * read until `enabled`. A palette that opens again lists the project's kept
 * answer while the read refreshes it.
 */
export function useRefsRead(projectId: string, enabled = true) {
  const { state } = useSession();
  const { discovery } = useBranchSandboxes(state.status === "signed-in");
  const answers = useKeptPaletteReads()?.refs;
  const key =
    "viewer-refs:" + projectId + (discovery.kind === "on" ? "|agents" : "");
  return useResource(
    () => readRefs(projectId, grantedDiscovery(discovery)),
    key,
    enabled && discovery.kind !== "pending",
    [],
    { kept: answers && { answers, key } },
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
  const { workspaceSlug, projectSlug, address, onFollow } = place;
  return {
    branches: branchRows(refs?.branches ?? [], {
      workspaceSlug,
      projectSlug,
      address,
      follow: onFollow,
      onFollowAgent: place.onFollowAgent,
    }),
    pullRequests: (refs?.pullRequests ?? []).map((row) =>
      followed(rowFor(row, workspaceSlug, projectSlug, address), onFollow),
    ),
  };
}

/** The palette's read of the references, as `useRefsRead` gives it. */
export type RefsRead = ReturnType<typeof useRefsRead>;
