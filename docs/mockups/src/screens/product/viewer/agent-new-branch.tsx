import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/agents-composer.css";
import "../../../../styles/product/agents-new-branch.css";
import { ToneLabel } from "../../../components/button-parts";
import { LayerBeneath } from "../../../components/layer-beneath";
import { OptionsList } from "../../../entries/design/options-list.mockup";
import { Panel } from "../../../entries/design/panel.mockup";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import {
  agentBranch,
  startBranches,
  turn,
} from "../../../fixtures/agent-session";
import { sample } from "../../../fixtures/product";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { AttachClip, MessageField, ModelMenu } from "./agent-composer";
import { agentPath } from "./agent-tabs";
import { ViewerChrome } from "./chrome";

/**
 * The New branch dialog, which the + beside the branch selector opens over
 * the viewer: its top row with the branch control, the new branch's name and
 * the project, the field of the first message, and its foot with the attach
 * clip, the model menu and the filled Create. The branch control opens the
 * Start from list, and the clip its popover. The dialog is the registered
 * panel frame, a modal on desktop and a bottom sheet on a phone, which keeps
 * a Close of its own, because a touch reader has no Escape.
 */

/**
 * The drawings of the dialog: at rest, with its Start from list open, and
 * with its clip's popover open.
 */
const dialogPath = agentPath + "/new-branch";
const listPath = dialogPath + "/start-from";
const attachPath = dialogPath + "/attach";

/**
 * The branch control: the branch glyph, the start branch in mono and the
 * chevron. Its name says what it picks, and it opens the Start from list.
 */
function StartControl({ open }: { open: boolean }) {
  return (
    <Action
      instance="new-branch-start"
      label={newBranchCopy.control(agentBranch.from)}
      tone="secondary"
      size="sm"
      singleLine
      block
      to={open ? dialogPath : listPath}
      content={
        <span className="fo-new-branch-control">
          <AgentGlyph name="branch" size={14} />
          <code>{agentBranch.from}</code>
          <AgentGlyph name="chevron" size={12} />
        </span>
      }
    />
  );
}

/**
 * The Start from list, open beneath the branch control in the package's
 * surface chrome: its search field, then the shown branch, the default
 * branch and the other branches by their last change, the picked one
 * checked.
 */
function StartFromList() {
  return (
    <div className="fo-new-branch-list">
      <OptionsList
        moklyInstance="new-branch-start-from"
        label={newBranchCopy.startFrom}
        selected={startBranches[0]?.id ?? ""}
        options={[]}
        search={newBranchCopy.search}
        sections={[
          {
            title: newBranchCopy.startFrom,
            options: startBranches.map((branch) => ({
              id: branch.id,
              label: branch.name,
              detail: branch.detail,
            })),
          },
        ]}
        anchored
      />
    </div>
  );
}

/** The dialog's top row: the branch control, the new branch, the project. */
function TopRow({ open }: { open: boolean }) {
  return (
    <div className="fo-new-branch-top">
      <h1 className="fo-sr-only">{newBranchCopy.title}</h1>
      <span className="fo-new-branch-start">
        <StartControl open={open} />
        {open && <StartFromList />}
      </span>
      <span className="fo-new-branch-name">
        <AgentGlyph name="arrow" size={14} />
        <span>
          {newBranchCopy.to} <code>{agentBranch.name}</code>
        </span>
      </span>
      <span className="fo-new-branch-project">{sample.project}</span>
    </div>
  );
}

/**
 * The dialog over the viewer, with its field empty or holding a message. Its
 * clip leads to the drawing of the clip's popover, or, while that popover
 * shows, back to the dialog at rest.
 */
function NewBranchDialog({
  viewport,
  screen,
  open,
  message,
  attach = false,
}: {
  viewport: Viewport;
  screen: string;
  /** Whether the Start from list is open. */
  open: boolean;
  message?: string;
  /** Whether the clip's popover shows. */
  attach?: boolean;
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
          header={<TopRow open={open} />}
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
            <MessageField
              instance="new-branch-message"
              labelId="mkc-new-branch-message-label"
              name={newBranchCopy.field}
              rows={4}
              {...(message === undefined ? {} : { value: message })}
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
          </div>
        </Panel>
      </div>
    </div>
  );
}

/**
 * The dialog over the branch that Cal reads, with his first message typed:
 * Create makes the branch and starts its sandbox.
 */
// status: "ahead" (agent sessions, Claude)
export function AgentNewBranchScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewBranchDialog
      viewport={viewport}
      screen={dialogPath}
      open={false}
      message={turn.prompt}
    />
  );
}

/** The same dialog with its Start from list open, before the message. */
export function AgentNewBranchListScreen({ viewport }: { viewport: Viewport }) {
  return <NewBranchDialog viewport={viewport} screen={listPath} open />;
}

/**
 * The dialog with Cal's first message typed, after a press on its clip: the
 * popover over the clip says "Coming soon".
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
      message={turn.prompt}
      attach
    />
  );
}
