import { Textarea } from "../../../entries/design/textarea.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/**
 * The composer of the Agent tab and of the New branch dialog: one box that
 * holds the message field over its foot, with the attach clip, the model
 * menu and the send controls. The field's placeholder names it, so it draws
 * no label row.
 */

const copy = agentCopy.composer;

/**
 * The message field, named by the words that it shows while it is empty,
 * through a label for assistive technology. `labelId` is unique in the
 * document.
 */
export function MessageField({
  instance,
  labelId,
  name,
  value = "",
  rows,
}: {
  instance: string;
  labelId: string;
  /** The words that name the field, which its placeholder shows. */
  name: string;
  value?: string;
  /** The rows of text that the field shows. */
  rows: number;
}) {
  return (
    <Textarea
      moklyInstance={instance}
      label={name}
      labelId={labelId}
      placeholder={name}
      value={value}
      rows={rows}
      maxRows={8}
      plain
    />
  );
}

/**
 * The attach clip, drawn as the approved drafts draw it. What it attaches is
 * decision 190 of the agents panel plan, which is open, so no drawing shows
 * an attached file.
 */
export function AttachClip({ instance }: { instance: string }) {
  return (
    <Action
      instance={instance}
      label={copy.attach}
      icon="attach"
      iconOnly
      tone="quiet"
      size="sm"
    />
  );
}

/**
 * The model menu: the model, its effort in muted ink and the menu's chevron,
 * named by the model and the effort, with Opus at High first.
 */
export function ModelMenu({ instance }: { instance: string }) {
  return (
    <Action
      instance={instance}
      label={copy.modelName}
      tone="quiet"
      size="sm"
      singleLine
      content={
        <span className="fo-agent-model">
          <span className="fo-agent-model-name">{copy.model}</span>
          <span className="fo-agent-model-effort">{copy.effort}</span>
          <AgentGlyph name="chevron" size={12} />
        </span>
      }
    />
  );
}

/** What the composer's controls can do. */
export interface ComposerState {
  /** A turn runs: the field steers it, and Stop stands beside Send. */
  working?: boolean;
  /** What the field holds, such as a message that a refusal kept. */
  value?: string;
}

/**
 * The composer under the log: the field, "Message Claude", or "Steer Claude
 * while it works" while a turn runs, over the foot with the clip, the model
 * menu, Stop while a turn runs, and Send, an up arrow. A message during a
 * turn steers it, so the field stays open while the agent works.
 */
export function AgentComposer({ working = false, value }: ComposerState) {
  return (
    <div className="fo-agent-composer">
      <div className="fo-agent-composer-box">
        <MessageField
          instance="agent-message"
          labelId="mkc-agent-message-label"
          name={working ? copy.steer : copy.field}
          rows={2}
          {...(value === undefined ? {} : { value })}
        />
        <div className="fo-agent-foot">
          <AttachClip instance="agent-attach" />
          <ModelMenu instance="agent-model" />
          <span className="fo-agent-foot-end">
            {working && (
              <Action
                instance="agent-stop"
                label={copy.stop}
                icon="stop"
                tone="secondary"
                size="sm"
              />
            )}
            <Action
              instance="agent-send"
              label={copy.send}
              icon="send"
              iconOnly
              tone="secondary"
              size="sm"
            />
          </span>
        </div>
      </div>
    </div>
  );
}
