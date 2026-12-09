import { useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import { Textarea } from "../../../entries/design/textarea.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

/**
 * The composer of the Agent tab and of the New branch dialog: one box that
 * holds the message field over its foot, with the attach clip and its
 * popover, the model menu and the send controls. The field's placeholder
 * names it, so it draws no label row.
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
 * The clip of a drawing that draws the clip's popover: whether the popover
 * shows, and the drawing that a press on the clip leads to, the popover's
 * own or, from there, the drawing at rest.
 */
export interface ClipState {
  open: boolean;
  to: string;
}

/**
 * Where the clip's popover opens: above the clip by the package's 6px
 * gutter, its start edge on the clip's, so that it stays over the field of
 * the composer or the dialog, whose foot holds the clip. The surface keeps
 * 4px above and below its one line, 2px less than its 6px around a menu's
 * rows, so that the popover stays clear of the composer's first line.
 */
const popoverPlacement: ViewStyle = {
  bottom: "100%",
  left: 0,
  marginBottom: 6,
  paddingVertical: 4,
};

/**
 * The clip's popover in the package's surface chrome, as the open select and
 * the session history draw it: "Coming soon" on one line, as a status that a
 * screen reader announces.
 */
function SoonPopover() {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, popoverPlacement]}>
      <p className="fo-agent-soon" role="status">
        {copy.attachSoon}
      </p>
    </View>
  );
}

/**
 * The attach clip, which attaches nothing: a press opens its popover, which
 * says "Coming soon", so no drawing shows an attached file. One wrapper
 * holds the clip in every drawing and anchors the popover.
 */
export function AttachClip({
  instance,
  clip,
}: {
  instance: string;
  clip?: ClipState;
}) {
  return (
    <span className="fo-agent-attach">
      <Action
        instance={instance}
        label={copy.attach}
        icon="attach"
        iconOnly
        tone="quiet"
        size="sm"
        {...(clip === undefined ? {} : { to: clip.to })}
      />
      {clip?.open === true && <SoonPopover />}
    </span>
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
  /** The clip of the drawing that draws its popover. */
  clip?: ClipState;
  /**
   * Whether a refusal that the same send can pass stands above the
   * composer, so that Send reads Try again, as the Write failure rule asks.
   */
  retry?: boolean;
}

/**
 * The composer under the log: the field, "Message Claude", or "Steer Claude
 * while it works" while a turn runs, over the foot with the clip, the model
 * menu, Stop while a turn runs, and Send, an up arrow, which reads Try again
 * after a refusal that the same send can pass. A message during a turn
 * steers it, so the field stays open while the agent works.
 */
export function AgentComposer({
  working = false,
  value,
  clip,
  retry = false,
}: ComposerState) {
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
          <AttachClip
            instance="agent-attach"
            {...(clip === undefined ? {} : { clip })}
          />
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
              label={retry ? copy.retry : copy.send}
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
