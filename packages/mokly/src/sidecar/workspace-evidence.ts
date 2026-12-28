import type { PhysicalInput } from "../generated/sidecar/PhysicalInput.js";
import type { ReuseEvidence } from "../generated/sidecar/ReuseEvidence.js";

import { EVIDENCE_LIMIT } from "./physical-input-reader.js";

/** Add the observations of the workspace lookups, or nothing when two of them differ. */
export function mergedEvidence(
  evidence: ReuseEvidence,
  observed: ReadonlyMap<string, PhysicalInput>,
): ReuseEvidence | undefined {
  const inputs = { ...evidence.inputs };
  for (const [file, entry] of observed) {
    const prior = inputs[file];
    if (prior?.kind === "file" && entry.kind === "filePath") continue;
    if (
      prior &&
      !(prior.kind === "filePath" && entry.kind === "file") &&
      JSON.stringify(prior) !== JSON.stringify(entry)
    )
      return undefined;
    inputs[file] = entry;
  }
  const combined = { ...evidence, inputs };
  return Buffer.byteLength(JSON.stringify(combined)) <= EVIDENCE_LIMIT
    ? combined
    : undefined;
}
