import type { ReactNode } from "react";

import type { Project, Session } from "../../api/types";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { StateMessage } from "../../components/page-parts";
import type { Thread } from "../../data/threads";
import { useAddressedThread } from "../../viewer/threads/addressed";
import { threadCopy } from "../../viewer/threads/copy";
import { useProjectThreads } from "../../viewer/threads/scope";
import { followedProject } from "../../viewer/threads/shown";
import { AccountShell } from "../account/account-shell";
import { ViewerFrameWait } from "../viewer/frame-wait";

import { NotFoundScreen } from "./not-found-screen";
import { readerIdentity } from "./project-access";

/**
 * Resolve the thread that a viewer address names, before the viewer shows its
 * branch. An address that names none goes straight on. A short ID that this
 * reader can read no thread of is an address that does not exist.
 */
export function ThreadRoute({
  session,
  project,
  shortId,
  children,
}: {
  session: Session | undefined;
  project: Project;
  shortId: string | undefined;
  children: (thread: Thread | undefined) => ReactNode;
}) {
  const threads = useProjectThreads(followedProject(session, project));
  const addressed = useAddressedThread(project.id, shortId, threads);
  switch (addressed.kind) {
    case "none":
      return children(undefined);
    case "ready":
      return children(addressed.thread);
    case "reading":
      return (
        <ViewerFrameWait
          wait={threadCopy.opening}
          identity={readerIdentity(session)}
        />
      );
    case "missing":
      return <NotFoundScreen />;
    case "failed":
      return (
        <AccountShell
          screen="app-project"
          title={threadCopy.opening}
          identity={readerIdentity(session)}
        >
          <StateMessage
            title={threadCopy.openFailed}
            error
            details={<ErrorDetails reference={addressed.error.requestId} />}
            action={
              <Action
                label={threadCopy.retry}
                tone="primary"
                icon="retry"
                onPress={addressed.retry}
              />
            }
          />
        </AccountShell>
      );
  }
}
