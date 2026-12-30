import { InputFrame } from "@firna/ui/input";
import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { staticNoop } from "../../../components/static-controls";
import { Panel } from "../../../entries/layout/panel.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import { failureReference } from "../../../fixtures/product-states";
import {
  mainBranchName,
  newThreadPath,
  pricingPrompt,
  pricingThread,
  threadCopy,
  threadsPath,
} from "../../../fixtures/threads";
import { Action } from "../page-parts";

import { holdsSend } from "./agent-attachment-chips";
import { ComposerFrame, MessageField } from "./agent-composer";
import type { ComposerAttachments } from "./agent-composer";
import { LimitRefusal, PausedNotice } from "./agent-notices";
import { StopNoticeBlock } from "./agent-stop-notices";
import type { StopNotice } from "./agent-stop-notices";
import { Create } from "./new-thread-create";
import type { BoxState } from "./new-thread-create";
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

/** The notice that takes the message's place, over a foot that still creates. */
const stops: Partial<Record<BoxState, StopNotice>> = {
  spent: { kind: "spent", plan: "team" },
  "no-login": { kind: "no-login", detail: agentCopy.noLogin.detail },
};

/** What the box says over the message after a refused create. */
const causes: Partial<Record<BoxState, string>> = {
  failed: copy.failed,
  "no-start": copy.startGone,
};

/** The message over the foot, or the foot alone under a notice. */
function MessagePart({
  state,
  message,
  from,
  list,
  attachments,
}: {
  state: BoxState;
  message: string;
  from: string;
  list: StartList;
  attachments: ComposerAttachments | undefined;
}) {
  const stop = stops[state];
  if (stop !== undefined)
    return (
      <>
        <StopNoticeBlock frame="plain" notice={stop} tone="secondary" />
        <div className="fo-new-thread-foot">
          <StartFrom from={from} list={list} />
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
      after={<StartFrom from={from} list={list} />}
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
  if (state === "paused")
    return (
      <>
        <PausedNotice frame="plain" />
        {composer}
      </>
    );
  const cause = causes[state];
  if (cause !== undefined)
    return (
      <div className="fo-agent-send-failure">
        <WriteFailure
          moklyInstance="new-thread-failure"
          cause={cause}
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
  from = mainBranchName,
  list = "closed",
  attachments,
}: {
  viewport: Viewport;
  screen: string;
  state?: BoxState;
  title?: string;
  message?: string;
  /** The start branch, which is the default branch until the reader picks. */
  from?: string;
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
        from={from}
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
        <div className="fo-message-box-body">{body}</div>
      </Panel>
    </ThreadsLayer>
  );
}
