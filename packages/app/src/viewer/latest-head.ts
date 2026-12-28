import type { PublicationRef } from "../data/publications";

import { useViewSandbox } from "./use-view-sandbox";
import { needsResume } from "./view-sandbox";
import type { ViewSandboxStage } from "./view-sandbox";

export interface HeadSandbox {
  stage: ViewSandboxStage;
  ready: boolean;
}

/** Each visible visit prepares the exact head and follows the record it gets. */
export function useHeadSandbox(input: {
  projectId: string;
  reference: PublicationRef | undefined;
  sha: string | undefined;
  noticed: boolean;
}) {
  const { projectId, reference, sha, noticed } = input;
  const { outcome, stage } = useViewSandbox(
    reference && sha !== undefined
      ? {
          projectId,
          reference,
          commit: sha,
          repositoryConnected: true,
          noticed,
          background: true,
        }
      : undefined,
  );
  const head =
    outcome === "sandbox"
      ? { stage, ready: stage.kind === "live" || needsResume(stage) }
      : undefined;
  return { outcome, head };
}
