import type { VerificationReport, WorkflowRun } from "./evidence_contract.mjs";
import type { EvidenceGithub } from "./evidence_github.mjs";

export interface EvidenceRecord {
  mode: "evidence";
  outcome: "applicable" | "absent" | "invalid";
  taggedCommit: string;
  taggedTree: string;
  selectedRunId: number | null;
  selectedRunUrl: string | null;
  evidenceCommit: string | null;
  reportCount: number;
  reason: string;
}

export interface ReleaseEvidenceOptions {
  env?: Readonly<Record<string, string | undefined>>;
  repositoryRoot?: string;
  execute?: (
    command: string,
    args: string[],
    options?: { cwd: string },
  ) => Promise<{ stderr: string; stdout: string }>;
  write?: (file: string, contents: string | Uint8Array) => Promise<void>;
  writeOutput?: (name: string, value: string, outputPath?: string) => void;
  fetch?: typeof globalThis.fetch;
  createGithub?: (options: unknown) => EvidenceGithub;
  validateReports?: (
    reports: readonly unknown[],
    commit: string,
    runtimes: readonly string[],
  ) => void;
  readReports?: (root: string) => Promise<VerificationReport[]>;
  discoverNodeFiles?: (root: string) => Promise<string[]>;
  discoverBrowserFiles?: (root: string) => Promise<string[]>;
  /** The clock of the wait for the CI run of the release commit. */
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<unknown>;
  log?: (line: string) => void;
}

export function runReleaseEvidence(
  options?: ReleaseEvidenceOptions,
): Promise<EvidenceRecord>;

export type { WorkflowRun };
