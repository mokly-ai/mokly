import { useEffect } from "react";

import type { Project } from "../../api/types";
import { sendOnEnter } from "../../components/message-field";
import { useAgentMessagesPaused } from "../../data/configuration-provider";
import type { CreatedThread } from "../../data/threads";
import { NoLoginNotice, SignInNotice, SpentNotice } from "../agent/notices";
import { agentFoot } from "../agent/state";
import type { Spent, TabAccess } from "../agent/state";
import type { MessageContextState } from "../agent/use-message-context";
import { ViewerPanel } from "../panel";

import { threadCopy } from "./copy";
import {
  Create,
  MessagePart,
  NoticePart,
  TitleField,
} from "./new-thread-parts";
import { StartFrom } from "./new-thread-start";
import { refusesCreate, useNewThread } from "./new-thread-state";
import type { NewThreadDraft } from "./new-thread-state";

/**
 * The New thread box, which the + of the Threads panel opens over the viewer:
 * the thread's title, a first message to Claude under it, and a foot with the
 * attach clip, the model menu, the start branch and Create thread. One of the
 * title and the message is enough. It is the viewer's panel frame, a card
 * near the top on a pointer surface and a bottom sheet with Close on a
 * compact one.
 */

/**
 * The panes that the box's notices open, each after the box closes and keeps
 * its draft for the next opening.
 */
export interface NewThreadExits {
  openBilling: (draft: NewThreadDraft) => void;
  openAgents: (draft: NewThreadDraft) => void;
  /** Read the project again while the spent notice shows. */
  recheckSpent: () => void;
}

/**
 * The box over the viewer, for a reader who can make a thread. `kept` is the
 * draft that a notice's way on kept, which this opening starts from. The spent
 * notice comes before the no-login notice, and each stands for the message
 * alone. The sign-in notice stands for the whole box, because Mokly then can
 * make no branch.
 */
export function NewThreadBox({
  project,
  defaultBranch,
  access,
  readerId,
  kept,
  onClose,
  onCreated,
  onSpent,
  exits,
  context,
}: {
  project: Project;
  defaultBranch: string;
  access: Extract<TabAccess, { kind: "can-start" }>;
  readerId: string;
  kept: NewThreadDraft | undefined;
  onClose: () => void;
  onCreated: (created: CreatedThread) => void;
  onSpent: (spent: Spent) => void;
  exits: NewThreadExits;
  /** The context of the stage under the box. */
  context: MessageContextState;
}) {
  const state = useNewThread({
    projectId: project.id,
    defaultBranch,
    onCreated,
    onSpent,
    kept,
    context,
  });
  const paused = useAgentMessagesPaused();
  const { draft, create } = state;
  const signIn =
    access.signInRequired ||
    state.failure?.reason === "github-sign-in-required";
  // The notices of a message, by the rule of the Agent tab's composer.
  const foot = agentFoot({
    access: { ...access, signInRequired: false },
    readerId,
    place: { kind: "draft" },
    refusal: state.refusal,
  });
  const withMessage = foot.kind === "composer";
  // A notice in the message's place hides the chips, so a message that waits
  // for its files stops, and a title alone can still make a thread.
  const { renewing, stop } = state.files;
  useEffect(() => {
    if (renewing && !withMessage) stop();
  }, [renewing, withMessage, stop]);
  const refused = refusesCreate({ ...state, withMessage, paused });
  const onSend = () => state.send(withMessage);
  const onSubmit = sendOnEnter(refused, create, onSend);
  const parts = {
    state,
    start: (
      <StartFrom
        projectId={project.id}
        start={state.start}
        disabled={create.working}
        onPick={state.pick}
      />
    ),
    end: <Create state={state} refused={refused} onSend={onSend} />,
  };
  const body = () => {
    if (signIn) return <SignInNotice frame="plain" />;
    switch (foot.kind) {
      case "spent":
        return (
          <NoticePart
            {...parts}
            notice={
              <SpentNotice
                frame="plain"
                spent={foot.spent}
                owner={foot.owner}
                tone="secondary"
                onOpenBilling={() => exits.openBilling(draft)}
                onRecheck={exits.recheckSpent}
              />
            }
          />
        );
      case "no-login":
        return (
          <NoticePart
            {...parts}
            notice={
              <NoLoginNotice
                frame="plain"
                data={foot.data}
                owner={foot.owner}
                tone="secondary"
                onConnect={() => exits.openAgents(draft)}
                onOpenBilling={() => exits.openBilling(draft)}
              />
            }
          />
        );
      case "composer":
        return (
          <MessagePart
            {...parts}
            limit={foot.limit}
            paused={paused}
            onSubmit={onSubmit}
          />
        );
      default:
        return null;
    }
  };
  return (
    <ViewerPanel
      id="new-thread"
      title={threadCopy.add}
      header={
        signIn ? undefined : <TitleField state={state} onSubmit={onSubmit} />
      }
      wide
      closeOnPointer={false}
      className="fo-new-thread"
      onClose={onClose}
    >
      <div className="fo-message-box-body">{body()}</div>
    </ViewerPanel>
  );
}
