import type { ReactNode } from "react";

import { Action } from "../../components/action";
import { MessageField, sendOnEnter } from "../../components/message-field";

import type { CommandWrite } from "./commands";
import { commentCopy } from "./copy";
import { useComposerFocus } from "./focus";

/**
 * The composers of the Comments tab, at its foot: the composer of a new
 * thread under the list, and the reply composer under an open thread. Each
 * is the plain Textarea in one box with its row of controls, which ends in
 * the up arrow that sends, as the Agent tab's composer does. A write keeps
 * the text in the field, disabled, while it runs, and a refused write keeps
 * it, so the reader sends it again.
 */

/** What one composer writes, and how. */
export interface ComposerWrite {
  text: string;
  onText: (next: string) => void;
  write: CommandWrite;
  send: () => void;
}

/**
 * The send control at the box's end: the up arrow alone at rest, named by
 * what it sends; while its write runs, the same control widens to its
 * working word with the busy spinner; and after a refusal, the write failure
 * stands around it, with the cause above Try again and Details under it. It
 * is one control throughout, so it keeps the reader's focus.
 */
function SendControl({
  label,
  working,
  heard,
  composer,
}: {
  label: string;
  working: string;
  heard: string;
  composer: ComposerWrite;
}) {
  const { write, send } = composer;
  const refused = write.error !== undefined && !write.working;
  return write.around(
    <Action
      label={write.working ? working : refused ? commentCopy.retry : label}
      {...(write.working
        ? {}
        : { icon: refused ? ("retry" as const) : ("send" as const) })}
      iconOnly={!write.working && !refused}
      tone="secondary"
      size="sm"
      singleLine
      write={write}
      operation={heard}
      onPress={send}
    />,
  );
}

/** One composer: what stands above its box, the box, and its controls. */
function Composer({
  above,
  over,
  name,
  start,
  send,
  composer,
}: {
  above?: ReactNode;
  over?: ReactNode;
  name: string;
  start?: ReactNode;
  send: { label: string; working: string; heard: string };
  composer: ComposerWrite;
}) {
  const { write } = composer;
  const { box, onSend } = useComposerFocus({
    working: write.working,
    refused: write.error !== undefined,
  });
  const press = () => {
    onSend();
    composer.send();
  };
  return (
    <div className="fo-comments-composer">
      {above}
      {over}
      <div className="fo-comments-box" ref={box}>
        <MessageField
          name={name}
          value={composer.text}
          onChange={composer.onText}
          onSubmit={sendOnEnter(false, write, press)}
          rows={1}
          disabled={write.working}
        />
        <div className="fo-comments-box-foot">
          <span className="fo-comments-box-start">{start}</span>
          <SendControl {...send} composer={{ ...composer, send: press }} />
        </div>
      </div>
    </div>
  );
}

/**
 * The composer of a new thread: "Comment on" where a pick gives parts to
 * choose, the field, Pick a part where the viewer gives a pick, and Post
 * comment. `above` stands over the box, such as the question before a draft
 * is discarded.
 */
export function NewComposer({
  name,
  choice,
  pick,
  above,
  composer,
}: {
  /** The field's words: Comment on the screen, or Add a comment. */
  name: string;
  /** "Comment on", after a pick. */
  choice?: ReactNode;
  /** Pick a part, where the viewer gives a pick. */
  pick?: ReactNode;
  above?: ReactNode;
  composer: ComposerWrite;
}) {
  return (
    <Composer
      above={above}
      over={choice}
      name={name}
      start={pick}
      send={{
        label: commentCopy.post,
        working: commentCopy.posting,
        heard: commentCopy.postingHeard,
      }}
      composer={composer}
    />
  );
}

/** The reply composer under an open thread. */
export function ReplyComposer({
  above,
  composer,
}: {
  above?: ReactNode;
  composer: ComposerWrite;
}) {
  return (
    <Composer
      above={above}
      name={commentCopy.replyField}
      send={{
        label: commentCopy.reply,
        working: commentCopy.replying,
        heard: commentCopy.replyingHeard,
      }}
      composer={composer}
    />
  );
}

/**
 * The question before the reader leaves a draft that is not sent, such as
 * for another screen: Keep writing keeps the draft and the screen, and
 * Discard drops the draft and makes the change.
 */
export function DiscardQuestion({
  onKeep,
  onDiscard,
}: {
  onKeep: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="fo-comments-ask">
      <p className="fo-comments-question">{commentCopy.discardQuestion}</p>
      <div className="fo-comments-edit-foot">
        <Action
          label={commentCopy.keepWriting}
          tone="quiet"
          size="sm"
          onPress={onKeep}
        />
        <Action
          label={commentCopy.discard}
          tone="danger"
          size="sm"
          onPress={onDiscard}
        />
      </div>
    </div>
  );
}
