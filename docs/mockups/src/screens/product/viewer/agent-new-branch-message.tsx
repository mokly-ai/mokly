import { ToneLabel } from "../../../components/button-parts";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import { agentOf } from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { agentName, turn } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { ComposerFrame, MessageField } from "./agent-composer";
import type { ClipState } from "./agent-composer";
import { LimitRefusal } from "./agent-notices";
import { agentPath } from "./agent-tabs";

/**
 * The New branch dialog's field with Cal's first message and its foot, in
 * the package's composer frame without its box, and the refusal of a start
 * at the workspace's limit around them.
 */

/**
 * What Create draws: ready to send; waiting, disabled, until the proposed
 * name and the start branch are known; its working word while its write
 * runs; or Try again after a refusal that the same start can pass.
 */
export type CreateState = "ready" | "waiting" | "creating" | "retry";

/** The drawing that Create leads to, where the branch starts. */
const startPath = agentPath + "/loading";

/**
 * Create, the filled send control at the foot's end, with its Enter glyph.
 * While its write runs, it keeps its place and says its working word with
 * the busy spinner, refuses a second press, and a screen reader hears the
 * operation, by the Write in progress rule, as Open pull request does.
 */
function CreateControl({ state }: { state: CreateState }) {
  if (state === "creating")
    return (
      <Action
        instance="new-branch-create"
        label={newBranchCopy.creating}
        tone="primary"
        size="sm"
        busy={newBranchCopy.creatingHeard}
      />
    );
  const label = state === "retry" ? newBranchCopy.retry : newBranchCopy.create;
  return (
    <Action
      instance="new-branch-create"
      label={label}
      tone="primary"
      size="sm"
      {...(state === "waiting" ? { disabled: true } : { to: startPath })}
      content={
        <span className="fo-new-branch-create">
          <ToneLabel label={label} tone="primary" size="sm" />
          <AgentGlyph name="enter" size={14} />
        </span>
      }
    />
  );
}

/**
 * The field with Cal's first message and the dialog's foot: the clip, which
 * leads to `clip`'s drawing where it has one, the model menu and Create.
 * While Create's write runs, the field keeps the message, disabled. The
 * field names the agent of `choice`, the model that Cal picked, or Claude,
 * the agent of the default model.
 */
export function FirstMessage({
  create = "ready",
  clip,
  choice,
}: {
  create?: CreateState;
  clip?: ClipState;
  choice?: ModelChoice;
}) {
  return (
    <ComposerFrame
      prefix="new-branch"
      frame="plain"
      {...(choice === undefined ? {} : { choice })}
      field={
        <MessageField
          instance="new-branch-message"
          labelId="mkc-new-branch-message-label"
          name={newBranchCopy.field(
            choice === undefined ? agentName : agentOf(choice),
          )}
          rows={4}
          value={turn.prompt}
          disabled={create === "creating"}
        />
      }
      {...(clip === undefined ? {} : { clip })}
      end={<CreateControl state={create} />}
    />
  );
}

/**
 * A start that the workspace's limit of two refused: the Agent tab's
 * refusal, in the dialog's plain frame, around the field and the foot, with
 * the rows of the running branches above, the cause directly above the
 * field, which keeps the message, Create reading Try again, and Details
 * beneath the foot.
 */
export function LimitedMessage() {
  return (
    <LimitRefusal frame="plain" composer={<FirstMessage create="retry" />} />
  );
}
