import type { ReactNode } from "react";

import { Segmented } from "../../../entries/forms/segmented.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { commentCopy, screenField } from "../../../fixtures/comment-copy";
import type { ThreadPart } from "../../../fixtures/comments";
import { causes, failureReference } from "../../../fixtures/product-states";
import { currentScreen } from "../../../fixtures/viewer-catalogue";
import { Action } from "../page-parts";

import { MessageField } from "./agent-composer";
import { partName } from "./comments-pins";

// status: "ahead" (comments)

/**
 * The composers of the Comments tab, at its foot: the composer of a new
 * thread under the list, and the reply composer under an open thread. Each
 * is the registered Textarea, plain, in one box with its row of controls,
 * which ends in the up arrow that sends, as the Agent tab's composer does.
 * A write keeps the text in the field, disabled, while it runs, and a
 * refused write keeps it, so the reader sends it again.
 */

/**
 * How a composer's write goes: at rest, running, or refused, in which case
 * the shared fragment says the cause above Try again, with the reference
 * under it, and the field keeps the text.
 */
export type ComposerWrite = "rest" | "sending" | "refused";

/**
 * The box round a composer's field and its row of controls. `empty` mutes
 * the arrow while the field holds no text.
 */
function ComposerBox({
  field,
  start,
  end,
  empty,
}: {
  field: ReactNode;
  start?: ReactNode;
  end: ReactNode;
  empty: boolean;
}) {
  return (
    <div className="fo-comments-box" data-empty={empty ? "" : undefined}>
      {field}
      <div className="fo-comments-box-foot">
        <span className="fo-comments-box-start">{start}</span>
        {end}
      </div>
    </div>
  );
}

/**
 * The send control at the box's end: the up arrow alone at rest, named by
 * what it sends; while its write runs, the same control widens to its
 * working word with the busy spinner; and after a refusal, the shared write
 * failure stands in its place, with the cause above Try again and Details
 * under it.
 */
function SendControl({
  prefix,
  label,
  working,
  heard,
  write,
  to,
}: {
  prefix: string;
  label: string;
  working: string;
  heard: string;
  write: ComposerWrite;
  to?: string;
}) {
  if (write === "refused")
    return (
      <WriteFailure
        moklyInstance={prefix + "-failure"}
        cause={causes.busy}
        reference={failureReference}
        control={
          <Action
            instance={prefix + "-retry"}
            label={commentCopy.retry}
            icon="retry"
            tone="secondary"
            size="sm"
            singleLine
          />
        }
      />
    );
  if (write === "sending")
    return (
      <Action
        instance={prefix}
        label={working}
        tone="secondary"
        size="sm"
        singleLine
        busy={heard}
      />
    );
  return (
    <Action
      instance={prefix}
      label={label}
      icon="send"
      iconOnly
      tone="secondary"
      size="sm"
      {...(to === undefined ? {} : { to })}
    />
  );
}

/**
 * What a new thread is on, after a pick: the parts of the pick to choose
 * from, and the one chosen. Without a pick, the thread is on the screen.
 */
export interface PickedTarget {
  instance: ThreadPart;
  element: ThreadPart;
}

/**
 * "Comment on": the registered Segmented as a field, which chooses the
 * screen, the picked instance or the picked element, with the instance
 * chosen, because an instance follows its part best.
 */
function TargetChoice({ target }: { target: PickedTarget }) {
  return (
    <Segmented
      moklyInstance="comments-target"
      label={commentCopy.on}
      field
      compact
      value="instance"
      options={[
        { label: commentCopy.screen, value: "screen" },
        { label: partName(target.instance), value: "instance" },
        { label: partName(target.element), value: "element" },
      ]}
    />
  );
}

/**
 * The composer of a new thread: the field, Pick a part, which starts the
 * pick of a part on the stage and draws pressed while it runs, and Post
 * comment. Without a pick the field says that the comment is on the shown
 * screen; after a pick, "Comment on" chooses the part. `above` stands over
 * the box, such as the question before a draft is discarded.
 */
export function NewComposer({
  text = "",
  target,
  picking = false,
  write = "rest",
  pickTo,
  postTo,
  above,
}: {
  text?: string;
  target?: PickedTarget;
  picking?: boolean;
  write?: ComposerWrite;
  /** The drawing that Pick a part leads to. */
  pickTo?: string;
  /** The drawing that Post comment leads to. */
  postTo?: string;
  above?: ReactNode;
}) {
  const sending = write === "sending";
  return (
    <div className="fo-comments-composer">
      {above}
      {target !== undefined && <TargetChoice target={target} />}
      <ComposerBox
        empty={text === ""}
        field={
          <MessageField
            instance="comments-field"
            labelId="mkc-comments-field"
            name={
              target === undefined
                ? screenField(currentScreen.title)
                : commentCopy.partField
            }
            value={text}
            rows={1}
            disabled={sending}
          />
        }
        start={
          <Action
            instance="comments-pick"
            label={commentCopy.pick}
            icon="pick"
            tone="quiet"
            size="sm"
            singleLine
            pressed={picking}
            disabled={sending}
            {...(pickTo === undefined ? {} : { to: pickTo })}
          />
        }
        end={
          <SendControl
            prefix="comments-post"
            label={commentCopy.post}
            working={commentCopy.posting}
            heard={commentCopy.postingHeard}
            write={write}
            {...(postTo === undefined ? {} : { to: postTo })}
          />
        }
      />
    </div>
  );
}

/** The reply composer under an open thread. */
export function ReplyComposer({
  text = "",
  write = "rest",
  above,
}: {
  text?: string;
  write?: ComposerWrite;
  above?: ReactNode;
}) {
  return (
    <div className="fo-comments-composer">
      {above}
      <ComposerBox
        empty={text === ""}
        field={
          <MessageField
            instance="comments-reply-field"
            labelId="mkc-comments-reply-field"
            name={commentCopy.replyField}
            value={text}
            rows={1}
            disabled={write === "sending"}
          />
        }
        end={
          <SendControl
            prefix="comments-reply"
            label={commentCopy.reply}
            working={commentCopy.replying}
            heard={commentCopy.replyingHeard}
            write={write}
          />
        }
      />
    </div>
  );
}

/**
 * The question before the reader leaves a draft that is not sent, such as
 * for another screen: Keep writing keeps the draft and the screen, and
 * Discard drops the draft and makes the change.
 */
export function DiscardQuestion() {
  return (
    <div className="fo-comments-ask">
      <p className="fo-comments-question">{commentCopy.discardQuestion}</p>
      <div className="fo-comments-edit-foot">
        <Action
          instance="comments-discard-keep"
          label={commentCopy.keepWriting}
          tone="quiet"
          size="sm"
        />
        <Action
          instance="comments-discard"
          label={commentCopy.discard}
          tone="danger"
          size="sm"
        />
      </div>
    </div>
  );
}

/**
 * The line in the composer's place on a pull request that takes no new
 * comments: merged, or closed without a merge.
 */
export function ReadOnlyLine({ state }: { state: "merged" | "closed" }) {
  return <p className="fo-comments-read-only">{commentCopy[state]}</p>;
}
