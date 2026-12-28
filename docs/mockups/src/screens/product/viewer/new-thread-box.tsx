import { InputFrame } from "@firna/ui/input";
import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { ToneLabel } from "../../../components/button-parts";
import { staticNoop } from "../../../components/static-controls";
import { Panel } from "../../../entries/layout/panel.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { failureReference } from "../../../fixtures/product-states";
import {
  newThreadPath,
  pricingPrompt,
  pricingThread,
  threadCopy,
  threadsPath,
  threadStartingPath,
} from "../../../fixtures/threads";
import { useMockupRenderContext } from "../../../render-context";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { holdsSend } from "./agent-attachment-chips";
import { ComposerFrame, MessageField } from "./agent-composer";
import type { ComposerAttachments } from "./agent-composer";
import { LimitRefusal } from "./agent-notices";
import { StopNoticeBlock } from "./agent-stop-notices";
import { StartFrom } from "./new-thread-start";
import type { StartList } from "./new-thread-start";
import { ThreadsLayer } from "./threads-layer";

/**
 * The New thread box, which the + of the Threads panel opens over the
 * viewer: the thread's title, a first message to Claude under it, and a foot
 * with the attach clip, the model menu, the start branch and Create thread.
 * One of the title and the message is enough: Claude names a thread that
 * has a message alone, and a thread with a title alone gets its branch at
 * once and no turn. The box names no branch of its own, because the title
 * or the message gives the new branch its name.
 */

const copy = threadCopy.box;

/** The drawing of the files that the clip picked. */
export const newThreadFilesPath = newThreadPath + "/attachments";

/**
 * What stands around the box's message:
 *
 * - `ready` and `blank`: Create thread waits disabled while both the title
 *   and the message are blank, or while an attachment holds the message.
 * - `creating`: the write runs, and both fields keep their text, disabled.
 * - `failed`: GitHub refused the new branch.
 * - `limit`: the workspace's two running turns refuse the first message.
 * - `spent`: no message can start a turn, so the notice takes its place, and
 *   the title alone still creates the thread.
 * - `sign-in`: no branch can be made with the reader's GitHub token, so the
 *   notice takes the whole box.
 */
export type BoxState =
  "ready" | "blank" | "creating" | "failed" | "limit" | "spent" | "sign-in";

/** Create thread, the box's one filled action, with its Enter glyph. */
function Create({
  state,
  message,
  files = false,
}: {
  state: BoxState;
  message: boolean;
  /**
   * Whether files or a context go with the message, which the drawing of the
   * started thread does not hold, so Create thread leads nowhere.
   */
  files?: boolean;
}) {
  const { viewport } = useMockupRenderContext();
  if (state === "creating")
    return (
      <Action
        instance="new-thread-create"
        label={copy.creating}
        tone="primary"
        size="sm"
        busy={copy.creatingHeard}
      />
    );
  const again = state === "failed" || state === "limit";
  // A phone's foot has room for one word beside its other controls.
  const label = again
    ? threadCopy.retry
    : viewport === "mobile"
      ? copy.createShort
      : copy.create;
  return (
    <Action
      instance="new-thread-create"
      label={label}
      {...(label === copy.createShort ? { whole: copy.create } : {})}
      tone="primary"
      size="sm"
      {...(state === "blank" ? { disabled: true } : {})}
      {...(state === "ready" && !files
        ? { to: message ? threadStartingPath : pricingThread.to }
        : {})}
      content={
        <span className="fo-new-branch-create">
          <ToneLabel label={label} tone="primary" size="sm" />
          <AgentGlyph name="enter" size={14} />
        </span>
      }
    />
  );
}

/** The thread's title, the box's first field. */
function TitleField({ value, disabled }: { value: string; disabled: boolean }) {
  return (
    <>
      <h1 className="fo-sr-only">{threadCopy.add}</h1>
      <div className="fo-new-thread-title">
        <InputFrame
          accessibilityLabel={threadCopy.field}
          placeholder={threadCopy.field}
          variant="seamless"
          focusIndicator="none"
          size="lg"
          value={value}
          onChangeText={staticNoop}
          editable={!disabled}
        />
      </div>
    </>
  );
}

/** The message over the foot, or the foot alone under the spent notice. */
function MessagePart({
  state,
  message,
  list,
  attachments,
}: {
  state: BoxState;
  message: string;
  list: StartList;
  attachments: ComposerAttachments | undefined;
}) {
  if (state === "spent")
    return (
      <>
        <StopNoticeBlock
          frame="plain"
          notice={{ kind: "spent", plan: "team" }}
          tone="secondary"
        />
        <div className="fo-new-thread-foot">
          <StartFrom list={list} />
          <Create state={state} message={false} />
        </div>
      </>
    );
  const composer = (
    <ComposerFrame
      prefix="new-thread"
      frame="plain"
      field={
        <MessageField
          instance="new-thread-message"
          labelId="mkc-new-thread-message-label"
          name={copy.message}
          rows={4}
          value={message}
          disabled={state === "creating"}
        />
      }
      {...(attachments !== undefined
        ? { attachments }
        : state === "creating"
          ? {}
          : { clip: newThreadFilesPath })}
      after={<StartFrom list={list} />}
      end={
        <Create
          state={state}
          message={message !== ""}
          files={attachments !== undefined}
        />
      }
    />
  );
  if (state === "limit")
    return <LimitRefusal frame="plain" composer={composer} />;
  if (state === "failed")
    return (
      <div className="fo-agent-send-failure">
        <WriteFailure
          moklyInstance="new-thread-failure"
          cause={copy.failed}
          reference={failureReference}
          control={composer}
        />
      </div>
    );
  return composer;
}

/** The box over the viewer, with the text that a drawing types into it. */
export function NewThreadBox({
  viewport,
  screen,
  state = "ready",
  title = pricingThread.title,
  message = pricingPrompt,
  list = "closed",
  attachments,
}: {
  viewport: Viewport;
  screen: string;
  state?: BoxState;
  title?: string;
  message?: string;
  list?: StartList;
  /**
   * The chips over the message, or the drop zone. A chip that holds the
   * send, or a blank message under a file, makes Create thread wait.
   */
  attachments?: ComposerAttachments;
}) {
  const chips = attachments?.chips ?? [];
  const held = holdsSend(chips) || (chips.length > 0 && message === "");
  const body: ReactNode =
    state === "sign-in" ? (
      <StopNoticeBlock frame="plain" notice={{ kind: "sign-in" }} />
    ) : (
      <MessagePart
        state={held ? "blank" : state}
        message={message}
        list={list}
        attachments={attachments}
      />
    );
  return (
    <ThreadsLayer viewport={viewport} screen={screen} className="fo-new-thread">
      <Panel
        moklyInstance="panel-new-thread"
        label={threadCopy.add}
        header={
          state === "sign-in" ? (
            <h1 className="fo-viewer-panel-title">{threadCopy.add}</h1>
          ) : (
            <TitleField value={title} disabled={state === "creating"} />
          )
        }
        {...(viewport === "mobile"
          ? {
              actions: (
                <Action
                  instance="new-thread-close"
                  label={copy.close}
                  tone="quiet"
                  size="sm"
                  to={threadsPath}
                />
              ),
            }
          : {})}
      >
        <div className="fo-new-branch-body">{body}</div>
      </Panel>
    </ThreadsLayer>
  );
}
