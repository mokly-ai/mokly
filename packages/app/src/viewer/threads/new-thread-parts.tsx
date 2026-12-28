import { InputFrame } from "@firna/ui/input";
import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { TextInput } from "react-native";

import { AgentComposer } from "@mokly/ui/agent-composer";
import { AgentRefusal } from "@mokly/ui/agent-notices";

import { canRetry, formError } from "../../api/form-error";
import { Action } from "../../components/action";
import { ToneLabel } from "../../components/action-label";
import { AgentIcon } from "../../components/agent-icons";
import { MessageField } from "../../components/message-field";
import { writeFailure } from "../../components/write-failure";
import { useCompact } from "../../layout/viewport";
import { writeLabel } from "../../settings/write";
import { AttachArea, composerChips } from "../agent/attachments";
import { AttachClip, ModelMenu } from "../agent/composer-parts";
import { composerCopy, noticeCopy } from "../agent/copy";
import { LimitRows, PausedLine } from "../agent/notices";
import type { AgentFoot } from "../agent/state";

import { threadCopy } from "./copy";
import type { NewThreadState } from "./new-thread-state";
import { longestTitle } from "./row-title";

/** The parts of the New thread box: its title, its message and its foot. */

const copy = threadCopy.box;

/** The title, the box's first field, which the box's opening focuses. */
export function TitleField({
  state,
  onSubmit,
}: {
  state: NewThreadState;
  onSubmit: () => void;
}) {
  const field = useRef<TextInput>(null);
  useLayoutEffect(() => field.current?.focus(), []);
  return (
    <div className="fo-new-thread-title">
      <InputFrame
        inputRef={field}
        accessibilityLabel={threadCopy.field}
        placeholder={threadCopy.field}
        variant="seamless"
        focusIndicator="none"
        size="lg"
        maxLength={longestTitle}
        value={state.title}
        onChangeText={state.setTitle}
        onSubmitEditing={onSubmit}
        editable={!state.create.working}
        testID="new-thread-title"
      />
    </div>
  );
}

/** Create thread, the box's one filled action, with its Enter glyph. */
export function Create({
  state,
  refused,
  onSend,
}: {
  state: NewThreadState;
  refused: boolean;
  onSend: () => void;
}) {
  const compact = useCompact();
  const { create } = state;
  const label = writeLabel(
    {
      pending: create.pending,
      error: create.error,
      answered: create.error !== undefined && !retryable(state),
    },
    compact ? copy.createShort : copy.create,
    copy.creating,
    threadCopy.retry,
  );
  return (
    <Action
      label={label}
      accessibilityLabel={label === copy.createShort ? copy.create : undefined}
      tone="primary"
      size="sm"
      write={create}
      operation={copy.creatingHeard}
      disabled={refused}
      onPress={onSend}
      testID="new-thread-create"
      content={
        <span className="fo-message-box-send">
          <ToneLabel label={label} tone="primary" size="sm" />
          <AgentIcon name="enter" size={14} />
        </span>
      }
    />
  );
}

/** Whether the refused create could pass with the same fields. */
function retryable({ refusal, failure }: NewThreadState): boolean {
  if (refusal) return refusal.kind === "limit";
  return failure === undefined || canRetry(failure);
}

/** What the box says over the message after a refused create. */
function causeOf(state: NewThreadState, limited: boolean): string | undefined {
  if (limited) return noticeCopy.limit.cause;
  return (
    state.failure &&
    formError(state.failure, {
      "branch-refused": { field: "start", says: copy.failed },
      "start-branch-missing": { field: "start", says: copy.startMissing },
    }).message
  );
}

/** The message over the foot, in the package's composer without its box. */
export function MessagePart({
  state,
  limit,
  paused,
  start,
  end,
  onSubmit,
}: {
  state: NewThreadState;
  limit: Extract<AgentFoot, { kind: "composer" }>["limit"];
  paused: boolean;
  start: ReactNode;
  end: ReactNode;
  onSubmit: () => void;
}) {
  const { create, files } = state;
  return (
    <>
      {paused && <PausedLine />}
      <AgentRefusal
        frame="plain"
        rows={limit && <LimitRows branches={limit.branches} />}
      >
        <div className="fo-agent-send-failure">
          {writeFailure(
            causeOf(state, limit !== undefined),
            limit ? limit.error : state.failure,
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
                      name={copy.message}
                      value={state.message}
                      onChange={state.setMessage}
                      onSubmit={onSubmit}
                      rows={4}
                      disabled={create.working}
                      testID="new-thread-message"
                    />
                  }
                  attach={
                    <AttachClip
                      label={composerCopy.attach}
                      disabled={create.working}
                      onFiles={files.add}
                      testID="new-thread"
                    />
                  }
                  model={
                    <>
                      <ModelMenu
                        choice={state.model}
                        onChoose={state.setModel}
                      />
                      {start}
                    </>
                  }
                  end={end}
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
 * The notice that takes the place of the message, over the foot that still
 * makes a thread from the title alone.
 */
export function NoticePart({
  notice,
  state,
  start,
  end,
}: {
  notice: ReactNode;
  state: NewThreadState;
  start: ReactNode;
  end: ReactNode;
}) {
  return (
    <>
      {notice}
      {writeFailure(
        causeOf(state, false),
        state.failure,
        <div className="fo-new-thread-foot">
          {start}
          {end}
        </div>,
      )}
    </>
  );
}
