import type { Viewport } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { Panel } from "../../../entries/design/panel.mockup";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { Action } from "../page-parts";

import { FirstMessage, LimitedMessage } from "./agent-new-branch-message";
import { TopRow } from "./agent-new-branch-top";
import type { TopState } from "./agent-new-branch-top";
import { StopNoticeBlock } from "./agent-stop-notices";
import { agentPath } from "./agent-tabs";
import { ViewerChrome } from "./chrome";

/**
 * The New branch dialog, which the + beside the branch selector opens over
 * the viewer: its top row with the branch control, the new branch's name and
 * the project, the field of the first message, and its foot with the attach
 * clip, the model menu and the filled Create. The branch control opens the
 * Start from list, and the clip its popover. The dialog is the registered
 * panel frame, a modal on desktop and a bottom sheet on a phone, which keeps
 * a Close of its own, because a touch reader has no Escape. While the
 * workspace gets no new sandbox time, the spent notice stands in place of
 * the field and the foot, so no message can be sent, and while Mokly cannot
 * use the reader's GitHub token, the sign-in notice stands there.
 */

/**
 * The drawings of the dialog: at rest, with its Start from list open, with
 * its clip's popover open, on a spent pool, and with a GitHub token that
 * Mokly cannot use.
 */
export const dialogPath = agentPath + "/new-branch";
const listPath = dialogPath + "/start-from";
const attachPath = dialogPath + "/attach";
const spentPath = dialogPath + "/spent";
const signInPath = dialogPath + "/sign-in";

/**
 * What the dialog's body holds: Cal's first message, with the clip's
 * popover open or not; on a spent pool, the spent notice of Cal's Team
 * workspace with his Open billing; or, while Mokly cannot use his GitHub
 * token, the sign-in notice. No message can be sent with a notice. In a
 * drawing whose clip leads to no drawing of its popover, the message is
 * `ready`. While
 * the reads that Create needs run, or after the Start from list's read
 * failed, Create waits disabled; while Create's write runs, it is busy; and
 * after the limit of two refused the start, the refusal stands around the
 * field and the foot.
 */
export type DialogBody =
  | "message"
  | "ready"
  | "attach"
  | "spent"
  | "sign-in"
  | "waiting"
  | "creating"
  | "limit";

/**
 * The message and the foot, by what the body holds, with the model that Cal
 * picked, `choice`, where the drawing gives one.
 */
function MessageBody({
  body,
  choice,
}: {
  body: Exclude<DialogBody, "spent" | "sign-in">;
  choice?: ModelChoice;
}) {
  switch (body) {
    case "message":
    case "attach":
      return (
        <FirstMessage
          clip={{
            open: body === "attach",
            to: body === "attach" ? dialogPath : attachPath,
          }}
          {...(choice === undefined ? {} : { choice })}
        />
      );
    case "ready":
      return <FirstMessage {...(choice === undefined ? {} : { choice })} />;
    case "waiting":
      return <FirstMessage create="waiting" />;
    case "creating":
      return <FirstMessage create="creating" />;
    case "limit":
      return <LimitedMessage />;
  }
}

/** What stands in place of the field and the foot, where a notice does. */
function DialogNotice({ body }: { body: "spent" | "sign-in" }) {
  return (
    <StopNoticeBlock
      frame="plain"
      notice={
        body === "spent" ? { kind: "spent", plan: "team" } : { kind: "sign-in" }
      }
    />
  );
}

/**
 * The dialog over the viewer. Every drawing of the dialog with a field holds
 * the same message, so no link between them fills or empties the field.
 * `top` is what its top row draws: by default at rest with the Start from
 * list closed. With a notice the branch control leads to no other drawing,
 * because each drawing of the Start from list holds the field.
 */
export function NewBranchDialog({
  viewport,
  screen,
  top,
  body = "message",
  choice,
}: {
  viewport: Viewport;
  screen: string;
  top: TopState;
  body?: DialogBody;
  /** The model that Cal picked in the dialog's model menu. */
  choice?: ModelChoice;
}) {
  return (
    <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome viewport={viewport} published layered />
      </LayerBeneath>
      <div
        id="main"
        role="main"
        className="fo-viewer-surface fo-canvas-panel fo-new-branch"
      >
        <Panel
          moklyInstance="panel-new-branch"
          label={newBranchCopy.title}
          header={<TopRow state={top} />}
          {...(viewport === "mobile"
            ? {
                actions: (
                  <Action
                    instance="new-branch-close"
                    label={newBranchCopy.close}
                    tone="quiet"
                    size="sm"
                    to="product/viewer/standalone"
                  />
                ),
              }
            : {})}
        >
          <div className="fo-new-branch-body">
            {body === "spent" || body === "sign-in" ? (
              <DialogNotice body={body} />
            ) : (
              <MessageBody
                body={body}
                {...(choice === undefined ? {} : { choice })}
              />
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

/**
 * The dialog over the branch that Cal reads: Create makes the branch and
 * starts its sandbox.
 */
// status: "ahead" (agent sessions, Claude)
export function AgentNewBranchScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={dialogPath}
      top={{ kind: "ready", open: false, control: listPath }}
    />
  );
}

/** The same dialog with its Start from list open. */
export function AgentNewBranchListScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={listPath}
      top={{ kind: "ready", open: true, control: dialogPath }}
    />
  );
}

/**
 * The dialog after a press on its clip: the popover over the clip says
 * "Coming soon".
 */
export function AgentNewBranchAttachScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={attachPath}
      top={{ kind: "ready", open: false, control: listPath }}
      body="attach"
    />
  );
}

/**
 * The dialog while Cal's Team workspace gets no new sandbox time: the spent
 * notice with Open billing stands in place of the field and the foot.
 */
export function AgentNewBranchSpentScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={spentPath}
      top={{ kind: "ready", open: false }}
      body="spent"
    />
  );
}

/**
 * The dialog while Mokly cannot use Cal's GitHub token: the sign-in notice
 * stands in place of the field and the foot, as in the Agent tab.
 */
export function AgentNewBranchSignInScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={signInPath}
      top={{ kind: "ready", open: false }}
      body="sign-in"
    />
  );
}
