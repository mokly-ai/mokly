import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/agents-composer.css";
import "../../../../styles/product/agents-new-branch.css";
import { ToneLabel } from "../../../components/button-parts";
import { LayerBeneath } from "../../../components/layer-beneath";
import { Panel } from "../../../entries/design/panel.mockup";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import { turn } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { AttachClip, MessageField, ModelMenu } from "./agent-composer";
import { TopRow } from "./agent-new-branch-top";
import { SignInBlock, SpentBlock } from "./agent-notices";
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
const dialogPath = agentPath + "/new-branch";
const listPath = dialogPath + "/start-from";
const attachPath = dialogPath + "/attach";
const spentPath = dialogPath + "/spent";
const signInPath = dialogPath + "/sign-in";

/**
 * The field with Cal's first message and the dialog's foot: the clip, which
 * leads to the drawing of its popover, or, while that popover shows, back to
 * the dialog at rest, the model menu and Create.
 */
function FirstMessage({ attach }: { attach: boolean }) {
  return (
    <>
      <MessageField
        instance="new-branch-message"
        labelId="mkc-new-branch-message-label"
        name={newBranchCopy.field}
        rows={4}
        value={turn.prompt}
      />
      <div className="fo-agent-foot">
        <AttachClip
          instance="new-branch-attach"
          clip={{ open: attach, to: attach ? dialogPath : attachPath }}
        />
        <ModelMenu instance="new-branch-model" />
        <span className="fo-agent-foot-end">
          <Action
            instance="new-branch-create"
            label={newBranchCopy.create}
            tone="primary"
            size="sm"
            to={agentPath + "/loading"}
            content={
              <span className="fo-new-branch-create">
                <ToneLabel
                  label={newBranchCopy.create}
                  tone="primary"
                  size="sm"
                />
                <AgentGlyph name="enter" size={14} />
              </span>
            }
          />
        </span>
      </div>
    </>
  );
}

/**
 * What the dialog's body holds: Cal's first message, with the clip's
 * popover open or not; on a spent pool, the spent notice of Cal's Team
 * workspace with his Open billing; or, while Mokly cannot use his GitHub
 * token, the sign-in notice. No message can be sent with a notice.
 */
type DialogBody = "message" | "attach" | "spent" | "sign-in";

/** What stands in place of the field and the foot, where a notice does. */
function DialogNotice({ body }: { body: "spent" | "sign-in" }) {
  return body === "spent" ? <SpentBlock plan="team" /> : <SignInBlock />;
}

/**
 * The dialog over the viewer. Every drawing of the dialog with a field holds
 * the same message, so no link between them fills or empties the field.
 * With a notice the branch control leads to no other drawing, because each
 * drawing of the Start from list holds the field.
 */
function NewBranchDialog({
  viewport,
  screen,
  open,
  body = "message",
}: {
  viewport: Viewport;
  screen: string;
  /** Whether the Start from list is open. */
  open: boolean;
  body?: DialogBody;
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
          header={
            <TopRow
              open={open}
              {...(body === "spent" || body === "sign-in"
                ? {}
                : { control: open ? dialogPath : listPath })}
            />
          }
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
              <FirstMessage attach={body === "attach"} />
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
    <NewBranchDialog viewport={viewport} screen={dialogPath} open={false} />
  );
}

/** The same dialog with its Start from list open. */
export function AgentNewBranchListScreen({ viewport }: { viewport: Viewport }) {
  return <NewBranchDialog viewport={viewport} screen={listPath} open />;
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
      open={false}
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
      open={false}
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
      open={false}
      body="sign-in"
    />
  );
}
