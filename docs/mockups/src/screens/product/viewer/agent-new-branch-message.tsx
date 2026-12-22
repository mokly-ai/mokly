import { ToneLabel } from "../../../components/button-parts";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import { turn } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { holdsSend } from "./agent-attachment-chips";
import { ComposerFrame, MessageField } from "./agent-composer";
import type { ComposerAttachments } from "./agent-composer";
import { LimitRefusal } from "./agent-notices";
import { agentPath } from "./agent-tabs";

/**
 * The New branch dialog's field with Cal's first message and its foot, in
 * the package's composer frame without its box, and the refusal of a start
 * at the workspace's limit around them.
 */

/**
 * What Create draws: ready to send; waiting, disabled, until the start
 * branch is known; its working word while its write
 * runs; or Try again after a refusal that the same start can pass.
 */
export type CreateState = "ready" | "waiting" | "creating" | "retry";

/**
 * The drawing that Create leads to, where the branch starts. It draws the
 * first message without chips, so a Create with files attached leads
 * nowhere, as the Agent tab's Send does.
 */
const startPath = agentPath + "/loading";

/** A waiting Create is disabled, and a leading Create links the start. */
function createTarget(
  state: CreateState,
  leads: boolean,
): { disabled: true } | { to: string } | Record<string, never> {
  if (state === "waiting") return { disabled: true };
  return leads ? { to: startPath } : {};
}

/**
 * Create, the filled send control at the foot's end, with its Enter glyph.
 * While its write runs, it keeps its place and says its working word with
 * the busy spinner, refuses a second press, and a screen reader hears the
 * operation, by the Write in progress rule, as Open pull request does.
 */
function CreateControl({
  state,
  leads,
}: {
  state: CreateState;
  /** Whether Create leads to the drawing where the branch starts. */
  leads: boolean;
}) {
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
      {...createTarget(state, leads)}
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
 * While Create's write runs, the field keeps the message, disabled. With
 * `attachments`, their chips stand over the field, and Create waits disabled
 * while the field is blank or a chip holds the send, as Send does. With
 * chips, a ready Create leads nowhere.
 */
export function FirstMessage({
  create = "ready",
  clip,
  value = turn.prompt,
  attachments,
}: {
  create?: CreateState;
  /** The drawing that a press on the clip leads to. */
  clip?: string;
  value?: string;
  attachments?: ComposerAttachments;
}) {
  const chips = attachments?.chips ?? [];
  const held =
    attachments !== undefined && (value.trim() === "" || holdsSend(chips));
  return (
    <ComposerFrame
      prefix="new-branch"
      frame="plain"
      field={
        <MessageField
          instance="new-branch-message"
          labelId="mkc-new-branch-message-label"
          name={newBranchCopy.field}
          rows={4}
          value={value}
          disabled={create === "creating"}
        />
      }
      {...(clip === undefined ? {} : { clip })}
      {...(attachments === undefined ? {} : { attachments })}
      end={
        <CreateControl
          state={held ? "waiting" : create}
          leads={chips.length === 0}
        />
      }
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
