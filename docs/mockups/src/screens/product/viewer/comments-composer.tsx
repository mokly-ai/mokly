import type { ReactNode } from "react";

import { Segmented } from "../../../entries/design/segmented.mockup";
import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { commentCopy } from "../../../fixtures/comment-copy";
import type { ThreadPart } from "../../../fixtures/comments";
import { causes, failureReference } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import { MessageField } from "./agent-composer";
import { partName } from "./comments-pins";

/**
 * The composers of the comments panel, in its foot: the composer of a new
 * thread under the list, and the reply composer under an open thread. Each
 * is the registered Textarea, plain, in one box with its controls, as the
 * Agent tab's composer is. A write keeps the text in the field, disabled,
 * while it runs, and a refused write keeps it, so the reader sends it again.
 */

/** The box round a composer's field and its row of controls. */
function ComposerBox({
  field,
  children,
}: {
  field: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="fo-comments-box">
      {field}
      <div className="fo-comments-box-foot">{children}</div>
    </div>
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
 * pick of a part on the stage and draws pressed while it runs, and Comment.
 * Without a pick the field says that the comment is on this screen; after a
 * pick, "Comment on" chooses the part. `posting` draws Comment's write while
 * it runs, with the text kept in the disabled field.
 */
export function NewComposer({
  text = "",
  target,
  picking = false,
  posting = false,
  pickTo,
  commentTo,
}: {
  text?: string;
  target?: PickedTarget;
  picking?: boolean;
  posting?: boolean;
  /** The drawing that Pick a part leads to. */
  pickTo?: string;
  /** The drawing that Comment leads to. */
  commentTo?: string;
}) {
  return (
    <div className="fo-comments-composer">
      {target !== undefined && <TargetChoice target={target} />}
      <ComposerBox
        field={
          <MessageField
            instance="comments-field"
            labelId="mkc-comments-field"
            name={
              target === undefined
                ? commentCopy.commentField
                : commentCopy.partField
            }
            value={text}
            rows={2}
            disabled={posting}
          />
        }
      >
        <Action
          instance="comments-pick"
          label={commentCopy.pick}
          icon="pick"
          iconOnly
          tone="quiet"
          size="sm"
          pressed={picking}
          disabled={posting}
          {...(pickTo === undefined ? {} : { to: pickTo })}
        />
        <Action
          instance="comments-post"
          label={posting ? commentCopy.posting : commentCopy.comment}
          tone="primary"
          size="sm"
          {...(posting ? { busy: commentCopy.postingHeard } : {})}
          {...(commentTo === undefined ? {} : { to: commentTo })}
        />
      </ComposerBox>
    </div>
  );
}

/**
 * How a reply's write went: at rest, running, or refused, in which case
 * the shared fragment says the cause above Try again, with the reference
 * under it, and the field keeps the reply.
 */
export type ReplyWrite = "rest" | "sending" | "refused";

/** The reply composer under an open thread. */
export function ReplyComposer({
  text = "",
  write = "rest",
}: {
  text?: string;
  write?: ReplyWrite;
}) {
  const send =
    write === "refused" ? (
      <WriteFailure
        moklyInstance="comments-reply-failure"
        cause={causes.busy}
        reference={failureReference}
        control={
          <Action
            instance="comments-reply-retry"
            label={commentCopy.retry}
            tone="primary"
            size="sm"
          />
        }
      />
    ) : (
      <Action
        instance="comments-reply"
        label={write === "sending" ? commentCopy.replying : commentCopy.reply}
        tone="primary"
        size="sm"
        {...(write === "sending" ? { busy: commentCopy.replyingHeard } : {})}
      />
    );
  return (
    <div className="fo-comments-composer">
      <ComposerBox
        field={
          <MessageField
            instance="comments-reply-field"
            labelId="mkc-comments-reply-field"
            name={commentCopy.replyField}
            value={text}
            rows={2}
            disabled={write === "sending"}
          />
        }
      >
        {send}
      </ComposerBox>
    </div>
  );
}
