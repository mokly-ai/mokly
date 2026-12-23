import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent } from "react";
import type { TextInput } from "react-native";

import type { AgentDraftAttachment } from "@mokly/ui/agent-composer";
import {
  AgentComposer,
  AgentComposerAttachments,
  AgentDropZone,
} from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { ToneLabel } from "../../components/action-label";
import { AgentIcon } from "../../components/agent-icons";
import { MessageField, sendOnEnter } from "../../components/message-field";
import { writeFailure } from "../../components/write-failure";
import { useCompact } from "../../layout/viewport";
import { writeLabel } from "../../settings/write";
import { ViewerPanel } from "../panel";

import { feedbackCopy } from "./feedback-copy";
import { useFileDrop } from "./feedback-drop";
import { accepted, pastedFiles, sizeWords } from "./feedback-files";
import type { JudgedFile } from "./feedback-files";
import { canRetry, feedbackCause, useFeedback } from "./feedback-state";
import type { FeedbackState } from "./feedback-state";

/**
 * The Send feedback dialog, which the command palette's row opens over the
 * viewer: the message, the chips of its files over it, and the foot with the
 * clip, the files that it takes and Send. A pick, a paste and a drop
 * anywhere in the window attach files. It is the viewer's panel frame at the
 * New branch dialog's width and place, as the catalogue's
 * `feedback-screens.tsx` draws it.
 */

/** One chip over the field: its file, and the cause that refuses it. */
function chip({ file, cause }: JudgedFile): AgentDraftAttachment {
  return {
    key: file.key,
    name: file.name,
    size: sizeWords(file.bytes),
    glyph: <AgentIcon name={file.kind} size={16} />,
    thumbnail: file.kind === "picture" && file.data !== undefined && (
      <img className="fo-feedback-picture" src={file.data} alt="" />
    ),
    remove: feedbackCopy.remove(file.name),
    state: cause === undefined ? { kind: "ready" } : { kind: "failed", cause },
  };
}

/** The clip, which opens the device's file picker for one or more files. */
function AttachClip({ state }: { state: FeedbackState }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <Action
        label={feedbackCopy.attach}
        icon="attach"
        iconOnly
        tone="quiet"
        size="sm"
        disabled={state.write.working}
        onPress={() => picker.current?.click()}
        testID="feedback-attach"
      />
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept={accepted}
        data-testid="feedback-files"
        onChange={({ currentTarget }) => {
          state.attach([...(currentTarget.files ?? [])]);
          // The same file can be picked again after its removal.
          currentTarget.value = "";
        }}
      />
    </>
  );
}

/** Says each refused file and its cause to a reader who does not see the chip. */
function Refusals({ files }: { files: readonly JudgedFile[] }) {
  return (
    <p className="fo-sr-only" role="status">
      {files
        .flatMap(({ file, cause }) =>
          cause === undefined ? [] : [`${file.name}: ${cause}`],
        )
        .join(". ")}
    </p>
  );
}

/** The message with its files, inside the frame of a refused send. */
function Message({ state }: { state: FeedbackState }) {
  const compact = useCompact();
  const [field, setField] = useState<TextInput | null>(null);
  // A pointer surface can write at once. A touch surface waits for the
  // reader, so the sheet opens without the on-screen keyboard.
  useEffect(() => {
    if (!compact) field?.focus();
  }, [compact, field]);
  const { write } = state;
  const { error } = write;
  const label = writeLabel(
    { ...write, answered: error !== undefined && !canRetry(error) },
    feedbackCopy.send,
    feedbackCopy.sending,
    feedbackCopy.retry,
  );
  const cause = state.tooLong
    ? feedbackCopy.tooLong
    : error && feedbackCause(error);
  return (
    <div className="fo-agent-send-failure">
      {writeFailure(
        cause,
        error,
        <AgentComposer
          frame="plain"
          attachments={
            state.files.length > 0 && (
              <AgentComposerAttachments
                attachments={state.files.map(chip)}
                label={feedbackCopy.list}
                removeGlyph={<AgentIcon name="remove" size={14} />}
                retryGlyph={null}
                disabled={write.working}
                onRemove={state.remove}
              />
            )
          }
          field={
            <MessageField
              name={feedbackCopy.field}
              value={state.message}
              onChange={state.setMessage}
              onSubmit={sendOnEnter(state.refused, write, state.send)}
              rows={4}
              disabled={write.working}
              field={setField}
              testID="feedback-message"
            />
          }
          attach={<AttachClip state={state} />}
          model={
            <span className="fo-feedback-files">{feedbackCopy.files}</span>
          }
          end={
            <Action
              label={label}
              tone="primary"
              size="sm"
              write={write}
              operation={feedbackCopy.sendingHeard}
              disabled={state.refused}
              onPress={state.send}
              testID="feedback-send"
              content={
                <span className="fo-new-branch-create">
                  <ToneLabel label={label} tone="primary" size="sm" />
                  <AgentIcon name="enter" size={14} />
                </span>
              }
            />
          }
        />,
      )}
    </div>
  );
}

/** The dialog. `onClose` closes it, also after the message went out. */
export function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const state = useFeedback(onClose);
  const { write, attach } = state;
  const over = useFileDrop(write.working, attach);
  const paste = (event: ClipboardEvent) => {
    if (write.working) return;
    const names = state.files.map(({ file }) => file.name);
    const files = pastedFiles(event.clipboardData, names);
    if (files.length === 0) return;
    event.preventDefault();
    attach(files);
  };
  return (
    <ViewerPanel
      id="feedback"
      title={feedbackCopy.title}
      wide
      className="fo-new-branch fo-feedback"
      onClose={onClose}
    >
      <div className="fo-new-branch-body" onPaste={paste}>
        <Message state={state} />
        <Refusals files={state.files} />
        {over && (
          <div className="fo-feedback-drop">
            <AgentDropZone
              glyph={<AgentIcon name="drop" size={16} />}
              label={feedbackCopy.drop}
            />
          </div>
        )}
      </div>
    </ViewerPanel>
  );
}
