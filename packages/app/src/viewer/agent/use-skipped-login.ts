import { useEffect, useRef } from "react";

import type { SessionAgent } from "../../data/agent-sessions";
import { useResource } from "../../data/use-resource";

import { readLogins, skippedLogin } from "./skipped-login";
import type { SkippedLogin } from "./skipped-login";

/**
 * Call `change` each time the browser tab shows again. The listener calls it
 * with no argument, so a browser event never reaches it.
 */
function onTabShown(change: () => void): () => void {
  if (typeof document === "undefined") return () => undefined;
  const shown = () => {
    if (document.visibilityState === "visible") change();
  };
  document.addEventListener("visibilitychange", shown);
  return () => document.removeEventListener("visibilitychange", shown);
}

/**
 * The line of a skipped login of the shown agent over the reader's composer.
 * The logins are
 * read only while the reader has a composer, their own session's or a
 * draft's, and read again when a turn of the reader's own session ends
 * failed, when an Agents pane closes and when the browser tab shows again,
 * so the line comes with the failed turn that marked a login and goes after
 * that login is replaced or removed.
 */
export function useSkippedLogin(input: {
  workspaceId: string;
  /** The agent of the shown session, or of a draft's first message. */
  agent: SessionAgent;
  /** Whether the reader has a composer in the shown tab. */
  composer: boolean;
  /** The newest failed turn of the reader's own shown session. */
  failedTurn: number | undefined;
  /** Whether an Agents pane is open over the viewer. */
  agentsPane: boolean;
}): SkippedLogin | undefined {
  const { workspaceId, agent, composer, failedTurn, agentsPane } = input;
  const read = useResource(
    () => readLogins(workspaceId),
    "skipped-login:" + workspaceId,
    composer,
  );
  const reload = read.reload;

  const lastFailed = useRef(failedTurn);
  useEffect(() => {
    if (lastFailed.current === failedTurn) return;
    lastFailed.current = failedTurn;
    if (failedTurn !== undefined) reload();
  }, [failedTurn, reload]);

  const paneWasOpen = useRef(agentsPane);
  useEffect(() => {
    const closed = paneWasOpen.current && !agentsPane;
    paneWasOpen.current = agentsPane;
    if (closed) reload();
  }, [agentsPane, reload]);

  useEffect(
    () => (composer ? onTabShown(() => reload()) : undefined),
    [composer, reload],
  );

  return composer && read.state.status === "ready"
    ? skippedLogin(read.state.value, agent)
    : undefined;
}
