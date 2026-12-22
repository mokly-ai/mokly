import type { ColorScheme, Viewport } from "@mokly/mokly";
import { AgentNote, AgentPictureView, AgentPrompt } from "@mokly/ui/agent-log";

import { Panel } from "../../../entries/layout/panel.mockup";
import {
  attachedFiles,
  attachedTurn,
  attachmentCopy,
  droppedPrompt,
} from "../../../fixtures/agent-attachments";
import type { AttachedFile } from "../../../fixtures/agent-attachments";
import { agentCopy } from "../../../fixtures/agent-copy";
import { runningTurn, sessions, turn } from "../../../fixtures/agent-session";
import { members } from "../../../fixtures/product";
import { Action } from "../page-parts";

import { namedReader } from "./account-trigger";
import { SentChips } from "./agent-attachment-chips";
import { BranchPanel, newHead, pushedHead } from "./agent-branch-panel";
import type { BranchHead } from "./agent-branch-panel";
import { TurnReply, TurnWork } from "./agent-log";
import { AgentLayerPage, AgentPage } from "./agent-page";
import { SessionLog } from "./agent-panel";
import { agentPath, reviewerReader } from "./agent-tabs";
import { FinishedTurn, readSteps } from "./agent-turns";
import { SamplePicture } from "./sample-screen";

/**
 * The drawings of the chips of a sent message in the log: Cal's later
 * message with the screenshot and the console log after its turn, the same
 * log as a reviewer reads it, the larger view of the screenshot, the
 * screenshot's thumbnail that could not load, and a message with a
 * screenshot that a Stop dropped. Each is one screen component that renders
 * in both viewports.
 */

/** The drawing of the sent message, and of its screenshot's larger view. */
export const attachedPath = agentPath + "/attached";
const previewPath = attachedPath + "/preview";

/** The files of the sent message, in the order that Cal attached them. */
const sentFiles = [attachedFiles.shot, attachedFiles.log] as const;

/** The live screens with the sessions' edits. */
const liveStage = { kind: "live", edited: true } as const;

/** The head of the branch after the turn of the sent message: two commits. */
function attachedHead(screen: string): BranchHead {
  return { ...pushedHead(screen), commits: 2 };
}

/**
 * Cal's first turn, then his message with its chips and its turn, as `who`
 * sent them. The screenshot's chip leads to `opens`, where it has a drawing
 * to lead to, and `unloaded` draws it as a thumbnail that could not load.
 */
function AttachedLog({
  who = "You",
  opens,
  unloaded = false,
}: {
  who?: string;
  opens?: string;
  unloaded?: boolean;
}) {
  return (
    <SessionLog>
      <FinishedTurn who={who} />
      <FinishedTurn
        who={who}
        facts={attachedTurn}
        attachments={
          <SentChips
            files={sentFiles}
            unloaded={unloaded}
            {...(opens === undefined ? {} : { opens })}
          />
        }
      />
    </SessionLog>
  );
}

/** Cal's own tab after the turn of the sent message, with his composer. */
function AttachedPanel({
  viewport,
  screen,
  opens,
  unloaded = false,
}: {
  viewport: Viewport;
  screen: string;
  opens?: string;
  unloaded?: boolean;
}) {
  return (
    <BranchPanel viewport={viewport} head={attachedHead(screen)}>
      <AttachedLog
        unloaded={unloaded}
        {...(opens === undefined ? {} : { opens })}
      />
    </BranchPanel>
  );
}

/**
 * Cal's message with the screenshot and the console log, after its turn.
 * The screenshot's chip opens its larger view, and the log's chip opens
 * nothing.
 */
export function AgentAttachedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={attachedPath}
      stage={liveStage}
      panel={
        <AttachedPanel
          viewport={viewport}
          screen={attachedPath}
          opens={previewPath}
        />
      }
    />
  );
}

/**
 * Sam, a reviewer, reads Cal's session: the same chips under the message,
 * and the line that names its starter in the composer's place.
 */
export function AgentAttachedReaderScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = attachedPath + "/reader";
  const starter = sessions.wider.starter;
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={liveStage}
      account={namedReader(members[2])}
      access="read"
      panel={
        <BranchPanel
          viewport={viewport}
          head={{
            ...attachedHead(screen),
            reader: reviewerReader,
            pullRequest: "none",
          }}
          under={{ kind: "runs", starter }}
        >
          <AttachedLog who={starter} />
        </BranchPanel>
      }
    />
  );
}

/**
 * The larger view of a picture in the registered panel frame: the file's
 * name as the heading with its size beside it, Close, which leads back to
 * the log, and the picture.
 */
function PictureDialog({
  file,
  scheme,
  close,
}: {
  file: AttachedFile;
  /** The scheme of the screenshot that the file holds. */
  scheme: ColorScheme;
  close: string;
}) {
  return (
    <Panel
      moklyInstance="panel-agent-picture"
      label={file.name}
      header={
        <>
          <h1 className="fo-viewer-panel-title">{file.name}</h1>
          <span className="fo-viewer-panel-subtitle">{file.size}</span>
        </>
      }
      actions={
        <Action
          instance="agent-picture-close"
          label={attachmentCopy.close}
          tone="quiet"
          size="sm"
          to={close}
        />
      }
    >
      <div className="fo-agent-picture-body">
        <AgentPictureView
          picture={
            <SamplePicture scheme={scheme} fit="contain" label={file.name} />
          }
        />
      </div>
    </Panel>
  );
}

/** The screenshot's larger view, over Cal's tab. */
export function AgentAttachedPreviewScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentLayerPage
      viewport={viewport}
      screen={previewPath}
      stage={liveStage}
      panel={<AttachedPanel viewport={viewport} screen={previewPath} />}
      dialog={
        <PictureDialog
          file={attachedFiles.shot}
          scheme={attachedFiles.shot.picture}
          close={attachedPath}
        />
      }
    />
  );
}

/**
 * The screenshot's thumbnail could not load: its chip shows the glyph of a
 * missing picture and opens nothing.
 */
export function AgentAttachedUnloadedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = attachedPath + "/unloaded";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={liveStage}
      panel={<AttachedPanel viewport={viewport} screen={screen} unloaded />}
    />
  );
}

/**
 * Cal sent a message with a screenshot while his first turn ran, then
 * pressed Stop, which dropped the message: it never ran, and its chip stays
 * under it, above the note of the stop.
 */
export function AgentAttachedDroppedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = attachedPath + "/dropped";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false }}
      panel={
        <BranchPanel viewport={viewport} head={newHead(screen, false)}>
          <SessionLog>
            <AgentPrompt who="You">{turn.prompt}</AgentPrompt>
            <TurnReply text={runningTurn.said} />
            <TurnWork steps={readSteps} open={false} />
            <AgentPrompt who="You">{droppedPrompt}</AgentPrompt>
            <SentChips files={[attachedFiles.shot]} />
            <AgentNote>{agentCopy.stopped}</AgentNote>
          </SessionLog>
        </BranchPanel>
      }
    />
  );
}
