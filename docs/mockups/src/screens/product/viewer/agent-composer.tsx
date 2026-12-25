import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import {
  AgentComposer,
  AgentDropZone,
  AgentModelFace,
} from "@mokly/ui/agent-composer";
import type { AgentComposerFrame } from "@mokly/ui/agent-composer";

import { Textarea } from "../../../entries/forms/textarea.mockup";
import { attachmentCopy } from "../../../fixtures/agent-attachments";
import { agentCopy } from "../../../fixtures/agent-copy";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { DraftChips } from "./agent-attachment-chips";
import type { DraftChip } from "./agent-attachment-chips";
import { ContextChip } from "./agent-context-chip";
import type { ContextDraw } from "./agent-context-chip";
import { ModelMenuPopover } from "./agent-model-menu";

/**
 * The registered controls that the Agent tab's composer and the New branch
 * dialog share, in the slots of the package's composer frame: the chips of
 * the message's attachments over the message field, over the foot, with the
 * attach clip, the model menu and the send controls, and the drop zone over
 * them while files are dragged over the composer. The field's placeholder names it, so it draws no
 * label row. `agent-session-composer.tsx` draws the Agent tab's composer.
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
  disabled = false,
}: {
  instance: string;
  labelId: string;
  /** The words that name the field, which its placeholder shows. */
  name: string;
  value?: string;
  /** The rows of text that the field shows. */
  rows: number;
  /** Whether the field keeps its text, disabled, while a write sends it. */
  disabled?: boolean;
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
      {...(disabled ? { disabled } : {})}
    />
  );
}

/**
 * The attach clip, which opens the device's file picker. `to` is the drawing
 * that a press leads to, which shows the chips of the files that the reader
 * picked.
 */
function AttachClip({ instance, to }: { instance: string; to?: string }) {
  return (
    <Action
      instance={instance}
      label={copy.attach}
      icon="attach"
      iconOnly
      tone="quiet"
      size="sm"
      {...(to === undefined ? {} : { to })}
    />
  );
}

/**
 * What a composer holds of its attachments: the chips over its field, and
 * whether the reader drags files over it, so that the drop zone covers it.
 */
export interface ComposerAttachments {
  /** The chip of the message's context, first in the row. */
  context?: ContextDraw;
  chips?: readonly DraftChip[];
  drop?: boolean;
}

/**
 * The model menu of a drawing that draws the open menu: whether the menu
 * shows, and the drawing that a press on its face leads to, the open menu's
 * own or, from there, the drawing at rest.
 */
export interface MenuState {
  open: boolean;
  to: string;
}

/**
 * The face and the open menu stand in one box, which the open menu takes
 * its place from.
 */
const menuAnchor: ViewStyle = { position: "relative", flexShrink: 0 };

/**
 * The model menu: the package's face of the model, its effort in muted ink
 * and the menu's chevron, named by the model and the effort, with Opus at
 * High first. `menu` is the drawing's menu that leads to another drawing,
 * and draws the open menu above the face while it shows.
 */
function ModelMenu({ instance, menu }: { instance: string; menu?: MenuState }) {
  const face = (
    <Action
      instance={instance}
      label={copy.modelName}
      tone="quiet"
      size="sm"
      singleLine
      content={
        <AgentModelFace
          chevron={<AgentGlyph name="chevron" size={12} />}
          effort={copy.effort}
          model={copy.model}
        />
      }
      {...(menu === undefined ? {} : { to: menu.to })}
    />
  );
  if (menu === undefined) return face;
  return (
    <View style={menuAnchor}>
      {face}
      {menu.open && <ModelMenuPopover />}
    </View>
  );
}

/**
 * The package's composer frame with the registered controls of one
 * composer, whose instance keys start with `prefix`: the chips of its
 * attachments, the field, the clip, which leads to `clip`, the model menu,
 * open while `menu` says so, `end`, the send controls at the foot's end, and
 * the drop zone while files are dragged over it.
 */
export function ComposerFrame({
  prefix,
  frame,
  field,
  clip,
  menu,
  after,
  end,
  attachments = {},
}: {
  prefix: string;
  frame: AgentComposerFrame;
  field: ReactNode;
  /** The drawing that a press on the clip leads to. */
  clip?: string;
  menu?: MenuState;
  /** A control of the foot after the model menu. */
  after?: ReactNode;
  end: ReactNode;
  attachments?: ComposerAttachments;
}) {
  const { context, chips = [], drop = false } = attachments;
  const lead = context && <ContextChip draw={context} removable />;
  return (
    <AgentComposer
      frame={frame}
      field={field}
      attachments={
        chips.length > 0 || lead !== undefined ? (
          <DraftChips chips={chips} lead={lead} />
        ) : undefined
      }
      drop={
        drop ? (
          <AgentDropZone
            glyph={<AgentGlyph name="drop" size={16} />}
            label={attachmentCopy.drop}
          />
        ) : undefined
      }
      attach={
        <AttachClip
          instance={prefix + "-attach"}
          {...(clip === undefined ? {} : { to: clip })}
        />
      }
      model={
        <>
          <ModelMenu
            instance={prefix + "-model"}
            {...(menu === undefined ? {} : { menu })}
          />
          {after}
        </>
      }
      end={end}
    />
  );
}
