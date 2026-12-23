import type { ReactElement } from "react";

import type { Viewport } from "@mokly/mokly";
import {
  AgentComposer,
  AgentComposerAttachments,
  AgentDropZone,
} from "@mokly/ui/agent-composer";
import type { AgentDraftAttachment } from "@mokly/ui/agent-composer";

import { ToneLabel } from "../../../components/button-parts";
import { LayerBeneath } from "../../../components/layer-beneath";
import { Panel } from "../../../entries/layout/panel.mockup";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { attachmentCopy } from "../../../fixtures/agent-attachments";
import type { AttachedFile } from "../../../fixtures/agent-attachments";
import {
  feedbackCopy,
  feedbackFiles,
  feedbackPath,
  feedbackText,
} from "../../../fixtures/feedback";
import { failureReference } from "../../../fixtures/product-states";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { MessageField } from "./agent-composer";
import { ViewerChrome } from "./chrome";
import { SamplePicture } from "./sample-screen";

/**
 * The Send feedback dialog, which the command palette opens over the viewer:
 * the message, the chips of its files over it, and the foot with the clip,
 * the files that it takes and Send. The whole dialog takes dropped files. It
 * stands in the New branch dialog's frame, a modal on desktop and a bottom
 * sheet on a phone.
 */

/**
 * The situations of the dialog: with a message and two files, blank, with a
 * file that it refused, while the send runs, above the daily limit, and with
 * files dragged over it.
 */
type FeedbackState =
  "default" | "blank" | "refused" | "sending" | "limit" | "drop";

/** One chip: its file, and the cause when the dialog refused it. */
function chip(file: AttachedFile, cause?: string): AgentDraftAttachment {
  return {
    key: file.key,
    name: file.name,
    size: file.size,
    glyph: (
      <AgentGlyph
        name={
          file.kind === "text"
            ? "text"
            : file.kind === "picture"
              ? "picture"
              : "file"
        }
        size={16}
      />
    ),
    ...(file.picture === undefined
      ? {}
      : { thumbnail: <SamplePicture scheme={file.picture} fit="cover" /> }),
    remove: attachmentCopy.remove(file.name),
    state: cause === undefined ? { kind: "ready" } : { kind: "failed", cause },
  };
}

/** The chips of a drawing: Cal's two files, and the refused recording. */
function chipsOf(state: FeedbackState): AgentDraftAttachment[] {
  if (state === "blank") return [];
  const sent = [chip(feedbackFiles.shot), chip(feedbackFiles.log)];
  return state === "refused"
    ? [...sent, chip(feedbackFiles.recording, feedbackCopy.wrongType)]
    : sent;
}

/** Send with its Enter glyph, or its working word while the send runs. */
function SendControl({ state }: { state: FeedbackState }) {
  if (state === "sending")
    return (
      <Action
        instance="feedback-send"
        label={feedbackCopy.sending}
        tone="primary"
        size="sm"
        busy={feedbackCopy.sendingHeard}
      />
    );
  const label = state === "limit" ? feedbackCopy.retry : feedbackCopy.send;
  return (
    <Action
      instance="feedback-send"
      label={label}
      tone="primary"
      size="sm"
      {...(state === "blank" || state === "refused" ? { disabled: true } : {})}
      content={
        <span className="fo-new-branch-create">
          <ToneLabel label={label} tone="primary" size="sm" />
          <AgentGlyph name="enter" size={14} />
        </span>
      }
    />
  );
}

/** The chips, the field and the foot, in the package's composer frame. */
function Composer({ state }: { state: FeedbackState }) {
  const chips = chipsOf(state);
  return (
    <AgentComposer
      frame="plain"
      attachments={
        chips.length > 0 && (
          <AgentComposerAttachments
            attachments={chips}
            disabled={state === "sending"}
            label={attachmentCopy.list}
            removeGlyph={<AgentGlyph name="remove" size={14} />}
            retryGlyph={<AgentGlyph name="retry" size={14} />}
          />
        )
      }
      field={
        <MessageField
          instance="feedback-message"
          labelId="mkc-feedback-message-label"
          name={feedbackCopy.field}
          rows={4}
          value={state === "blank" ? "" : feedbackText}
          disabled={state === "sending"}
        />
      }
      attach={
        <Action
          instance="feedback-attach"
          label={feedbackCopy.attach}
          icon="attach"
          iconOnly
          tone="quiet"
          size="sm"
          disabled={state === "sending"}
          {...(state === "blank" ? { to: feedbackPath } : {})}
        />
      }
      model={<span className="fo-feedback-files">{feedbackCopy.files}</span>}
      end={<SendControl state={state} />}
    />
  );
}

/** The dialog over the viewer in one situation. */
function FeedbackDialog({
  state,
  viewport,
}: {
  state: FeedbackState;
  viewport: Viewport;
}) {
  return (
    <div
      className="folio-root fo-viewer-screen"
      data-mkc-screen={
        state === "default" ? feedbackPath : feedbackPath + "/" + state
      }
    >
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome viewport={viewport} published layered />
      </LayerBeneath>
      <div
        id="main"
        role="main"
        className="fo-viewer-surface fo-canvas-panel fo-new-branch fo-feedback"
      >
        <Panel
          moklyInstance="panel-feedback"
          label={feedbackCopy.title}
          header={
            <h1 className="fo-viewer-panel-title">{feedbackCopy.title}</h1>
          }
          actions={
            <Action
              instance="feedback-close"
              label={feedbackCopy.close}
              tone="quiet"
              size="sm"
              to="app/viewer/branch"
            />
          }
        >
          <div className="fo-new-branch-body">
            {state === "limit" ? (
              <div className="fo-agent-send-failure">
                <WriteFailure
                  moklyInstance="feedback-limit"
                  cause={feedbackCopy.limit("5 hours")}
                  reference={failureReference}
                  control={<Composer state={state} />}
                />
              </div>
            ) : (
              <Composer state={state} />
            )}
            {state === "drop" && (
              <div className="fo-feedback-drop">
                <AgentDropZone
                  glyph={<AgentGlyph name="drop" size={16} />}
                  label={feedbackCopy.drop}
                />
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

/** The screen component of one situation, for both viewports. */
function feedbackScreen(
  state: FeedbackState,
): (props: { viewport: Viewport }) => ReactElement {
  return function FeedbackDrawing({ viewport }: { viewport: Viewport }) {
    return <FeedbackDialog state={state} viewport={viewport} />;
  };
}

export const FeedbackScreen = feedbackScreen("default");
export const FeedbackBlankScreen = feedbackScreen("blank");
export const FeedbackRefusedScreen = feedbackScreen("refused");
export const FeedbackSendingScreen = feedbackScreen("sending");
export const FeedbackLimitScreen = feedbackScreen("limit");
export const FeedbackDropScreen = feedbackScreen("drop");
