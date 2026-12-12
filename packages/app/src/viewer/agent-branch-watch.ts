import type { AgentBranch } from "../api/types";
import { liveClient } from "../data/live-client";
import type { LiveClient, LiveState } from "../data/live-client";

export function watchAgentBranch(
  projectId: string,
  current: () => AgentBranch | undefined,
  reload: () => void,
  onState: (state: LiveState) => void,
  client: LiveClient = liveClient,
): () => void {
  return client.subscribe(projectId, {
    kinds: ["agent-branch", "connect-link"],
    onNotice(notice) {
      const branch = current();
      if (!branch) return;
      const link = branch.sandbox.link;
      if (
        (notice.kind === "agent-branch" && notice.id === branch.id) ||
        (notice.kind === "connect-link" &&
          (link === null || notice.id === link.id))
      ) {
        reload();
      }
    },
    onResync: reload,
    onState,
  });
}
