import type { ReactNode } from "react";

/**
 * The frame of the Agent tab's composer with the panel's inset around it,
 * which holds the write-failure fragment of a send: the cause directly above
 * the composer's box and Details beneath it, and above the fragment the rows
 * that a refusal at the workspace's limit counts. The frame stands at rest
 * too, so a refusal that comes or goes keeps the composer's node and the
 * reader's focus.
 */
export function RefusalFrame({ children }: { children: ReactNode }) {
  return <div className="fo-agent-refusal">{children}</div>;
}
