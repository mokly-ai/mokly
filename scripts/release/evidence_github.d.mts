import type {
  AssociatedPull,
  EvidenceResult,
  VerificationArtifact,
  WorkflowJob,
  WorkflowRun,
} from "./evidence_contract.mjs";

export interface GithubResult<T> {
  outcome: "applicable" | "absent" | "invalid";
  reason?: string;
  value?: T;
}

export interface EvidenceGithub {
  listPulls(commit: string): Promise<GithubResult<AssociatedPull[]>>;
  /** The successful CI runs of the event and head. */
  listRuns(
    event: string,
    headSha: string,
  ): Promise<GithubResult<WorkflowRun[]>>;
  /** Every CI run of the event and head, in any status. */
  listRunsInAnyStatus(
    event: string,
    headSha: string,
  ): Promise<GithubResult<WorkflowRun[]>>;
  /** One run in any status, also when no listing shows it. */
  readRun(runId: number): Promise<GithubResult<WorkflowRun>>;
  listJobs(runId: number): Promise<GithubResult<WorkflowJob[]>>;
  listArtifacts(runId: number): Promise<GithubResult<VerificationArtifact[]>>;
  readCommitTree(commit: string): Promise<GithubResult<string>>;
  downloadArtifact(
    artifact: VerificationArtifact,
    destination: string,
  ): Promise<EvidenceResult>;
}

export function createEvidenceGithub(options: {
  token: string;
  repository: string;
  serverUrl: string;
  fetch?: typeof globalThis.fetch;
  execute?: (
    command: string,
    args: string[],
  ) => Promise<{ stderr: string; stdout: string }>;
  write?: (file: string, bytes: Uint8Array) => Promise<void>;
}): EvidenceGithub;
