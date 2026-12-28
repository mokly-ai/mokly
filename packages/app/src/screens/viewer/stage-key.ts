import type { ViewerAddress } from "../../viewer/entry";

/**
 * The stage's key: one viewer for each address. The same project and
 * reference, and the same commit or none, keep the viewer across a change of
 * source; another reference, commit, publication, build or project mounts a
 * new one.
 */
export function stageKey(
  projectId: string,
  address: Pick<ViewerAddress, "publicationId" | "ref" | "commit" | "buildId">,
): string {
  const { publicationId, ref, commit, buildId } = address;
  const reference =
    ref === undefined
      ? ""
      : ref.kind === "branch"
        ? `branch:${ref.name}`
        : `pull-request:${ref.number}`;
  return JSON.stringify([projectId, reference, commit, publicationId, buildId]);
}
