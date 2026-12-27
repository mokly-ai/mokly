import type { DiscoveryAnswer } from "../data/agent-discovery";

import type { ViewerAddress } from "./entry";

/**
 * Whether the address resolves through a branch, which can be an agent branch:
 * a branch address, or a project address, which shows one of its branches. A
 * build or a publication that the address names wins.
 */
export function showsBranch(address: ViewerAddress): boolean {
  return (
    address.buildId === undefined &&
    address.publicationId === undefined &&
    address.commit === undefined &&
    address.ref?.kind !== "pull-request"
  );
}

/** The key of the read that one address needs, for the plan and the agents. */
export function addressKey(
  address: ViewerAddress,
  discovery: DiscoveryAnswer,
): string {
  const plan = address.publishingAllowed ? "allowed" : "refused";
  if (address.buildId) return "build:" + address.buildId;
  if (address.publicationId) return "publication:" + address.publicationId;
  const at = address.commit ? "@" + address.commit : "";
  const agents = discovery.kind === "on" && !at ? "|agents" : "";
  if (address.ref?.kind === "branch") {
    return plan + "|branch:" + address.ref.name + at + agents;
  }
  if (address.ref?.kind === "pull-request") {
    return plan + "|pull:" + address.ref.number + at;
  }
  return plan + "|standalone" + agents;
}
