import { AgentComposer } from "@mokly/ui/agent-composer";
import { AgentRefusal } from "@mokly/ui/agent-notices";

import { formError, nonRetryable } from "../../api/form-error";
import type { Project } from "../../api/types";
import { Action } from "../../components/action";
import { ToneLabel } from "../../components/action-label";
import { AgentIcon } from "../../components/agent-icons";
import { MessageField, sendOnEnter } from "../../components/message-field";
import { writeFailure } from "../../components/write-failure";
import type { AgentBranchCreated } from "../../data/agent-branches";
import { writeLabel } from "../../settings/write";
import { AttachArea, composerChips } from "../agent/attachments";
import { AttachClip, ModelMenu } from "../agent/composer-parts";
import { composerCopy, noticeCopy } from "../agent/copy";
import {
  LimitRows,
  NoLoginNotice,
  PausedLine,
  SignInNotice,
  SpentNotice,
} from "../agent/notices";
import { agentFoot } from "../agent/state";
import type { AgentFoot, Spent, TabAccess } from "../agent/state";
import type { MessageContextState } from "../agent/use-message-context";
import { ViewerPanel } from "../panel";

import { newBranchCopy } from "./new-branch-copy";
import { useNewBranch } from "./new-branch-state";
import type { NewBranchDraft, NewBranchState } from "./new-branch-state";
import { NewBranchTop } from "./new-branch-top";

/**
 * The New branch dialog, which New branch's + opens over the viewer: its top
 * row with the branch control, the new branch and the project, the field of
 * the first message, and its foot with the attach clip, the model menu and
 * the filled Create, which starts the branch. It is the viewer's panel frame,
 * a card near the top on a pointer surface and a bottom sheet with Close on a
 * compact one, as the catalogue's `agent-new-branch.tsx` draws it.
 */

/**
 * The panes that the dialog's notices open, each after the dialog closes and
 * keeps its draft for the next opening.
 */
export interface NewBranchExits {
  openBilling: (draft: NewBranchDraft) => void;
  openAgents: (draft: NewBranchDraft) => void;
  /** Read the project again while the spent notice shows. */
  recheckSpent: () => void;
}

/** The ways on of the dialog's notices, with the dialog's draft bound. */
interface NoticeExits {
  openBilling: () => void;
  openAgents: () => void;
  recheckSpent: () => void;
}

/**
 * The field with the first message and the dialog's foot, in the package's
 * composer frame without its box, inside the refusal frame: a refused start
 * reports its cause above the composer and Details beneath it, and a start at
 * the workspace's limit names the running branches above them.
 */
function FirstMessage({
  state,
  limit,
  paused,
}: {
  state: NewBranchState;
  limit: Extract<AgentFoot, { kind: "composer" }>["limit"];
  paused: Extract<AgentFoot, { kind: "composer" }>["paused"];
}) {
  const { create, files } = state;
  const own = create.error && !state.refusal ? create.error : undefined;
  const shown = limit ? limit.error : own;
  const cause = limit
    ? noticeCopy.limit.cause
    : own && formError(own, {}).message;
  const retryable =
    limit !== undefined ||
    (own !== undefined &&
      own.reason !== "unrecognized" &&
      !nonRetryable.has(own.reason));
  const label = writeLabel(
    { pending: create.pending, error: shown, answered: !retryable },
    newBranchCopy.create,
    newBranchCopy.creating,
    composerCopy.retry,
  );
  const refused =
    state.start === undefined ||
    state.message.trim() === "" ||
    files.held ||
    paused?.held === true;
  return (
    <>
      {paused && <PausedLine held={paused.held} />}
      <AgentRefusal
        frame="plain"
        rows={limit && <LimitRows branches={limit.branches} />}
      >
        <div className="fo-agent-send-failure">
          {writeFailure(
            cause,
            shown,
            <AttachArea files={files} disabled={create.working}>
              {(drop) => (
                <AgentComposer
                  frame="plain"
                  attachments={composerChips(
                    state.context,
                    files,
                    create.working,
                  )}
                  drop={drop}
                  field={
                    <MessageField
                      name={composerCopy.field}
                      value={state.message}
                      onChange={state.setMessage}
                      onSubmit={sendOnEnter(refused, create, state.send)}
                      rows={4}
                      disabled={create.working}
                      testID="new-branch-message"
                    />
                  }
                  attach={
                    <AttachClip
                      label={composerCopy.attach}
                      disabled={create.working}
                      onFiles={files.add}
                      testID="new-branch"
                    />
                  }
                  model={
                    <ModelMenu choice={state.model} onChoose={state.setModel} />
                  }
                  end={
                    <Action
                      label={label}
                      tone="primary"
                      size="sm"
                      write={create}
                      operation={newBranchCopy.creatingHeard}
                      disabled={refused}
                      onPress={state.send}
                      testID="new-branch-create"
                      content={
                        <span className="fo-new-branch-create">
                          <ToneLabel label={label} tone="primary" size="sm" />
                          <AgentIcon name="enter" size={14} />
                        </span>
                      }
                    />
                  }
                />
              )}
            </AttachArea>,
          )}
        </div>
      </AgentRefusal>
    </>
  );
}

/**
 * What the dialog's body holds, by the rule of the Agent tab's draft on a
 * branch that Mokly did not make: the spent notice while the workspace gets
 * no new sandbox time, which comes before the sign-in notice while Mokly
 * cannot use the reader's GitHub token, each in place of the field and the
 * foot, the no-login notice after a start that no login can run, and else
 * the first message.
 */
function DialogBody({
  foot,
  state,
  exits,
}: {
  foot: AgentFoot;
  state: NewBranchState;
  exits: NoticeExits;
}) {
  switch (foot.kind) {
    case "spent":
      return (
        <SpentNotice
          frame="plain"
          spent={foot.spent}
          owner={foot.owner}
          onOpenBilling={exits.openBilling}
          onRecheck={exits.recheckSpent}
        />
      );
    case "sign-in":
      return <SignInNotice frame="plain" />;
    case "no-login":
      return (
        <NoLoginNotice
          frame="plain"
          data={foot.data}
          owner={foot.owner}
          onConnect={exits.openAgents}
          onOpenBilling={exits.openBilling}
        />
      );
    case "composer":
      return (
        <FirstMessage state={state} limit={foot.limit} paused={foot.paused} />
      );
    default:
      return null;
  }
}

/**
 * The dialog over the viewer, for a reader who can start an agent branch.
 * `named` is the branch that the bar names, which the dialog starts from
 * until the reader picks another, when the start branches route lists it.
 * `kept` is the draft that a notice's way on kept, which this opening starts
 * from. After Create, the viewer shows the new branch with the Agent tab
 * current.
 */
export function NewBranchDialog({
  project,
  access,
  readerId,
  named,
  kept,
  onClose,
  onStarted,
  onSpent,
  exits,
  paused,
  context,
}: {
  project: Project;
  access: Extract<TabAccess, { kind: "can-start" }>;
  readerId: string;
  named: string | undefined;
  kept: NewBranchDraft | undefined;
  onClose: () => void;
  onStarted: (created: AgentBranchCreated) => void;
  onSpent: (spent: Spent) => void;
  exits: NewBranchExits;
  /** Whether the configuration answer says that agent messages are paused. */
  paused: boolean;
  /** The context of the stage under the dialog. */
  context: MessageContextState;
}) {
  const state = useNewBranch({
    projectId: project.id,
    named,
    onStarted,
    onSpent,
    kept,
    context,
  });
  const draft = state.draft;
  const noticeExits: NoticeExits = {
    openBilling: () => exits.openBilling(draft),
    openAgents: () => exits.openAgents(draft),
    recheckSpent: exits.recheckSpent,
  };
  const foot = agentFoot({
    access,
    readerId,
    place: { kind: "branch-draft", branch: state.start ?? "" },
    refusal: state.refusal,
    paused,
  });
  return (
    <ViewerPanel
      id="new-branch"
      title={newBranchCopy.title}
      header={
        <NewBranchTop
          project={project.name}
          start={state.start}
          rows={state.rows}
          onPick={state.pick}
          query={state.query}
          onQuery={state.setQuery}
          onRetry={state.reloadRows}
        />
      }
      wide
      closeOnPointer={false}
      className="fo-new-branch"
      onClose={onClose}
    >
      <div className="fo-new-branch-body">
        <DialogBody foot={foot} state={state} exits={noticeExits} />
      </div>
    </ViewerPanel>
  );
}
