import { useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import {
  AgentComposer,
  AgentModelFace,
  AgentPopoverStatus,
} from "@mokly/ui/agent-composer";
import type { AgentComposerFrame } from "@mokly/ui/agent-composer";

import { Textarea } from "../../../entries/design/textarea.mockup";
import { agentCopy } from "../../../fixtures/agent-copy";
import {
  effortLabels,
  modelLabel,
  modelMenuCopy,
} from "../../../fixtures/agent-models";
import type { ModelChoice } from "../../../fixtures/agent-models";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { ModelMenuPopover } from "./agent-model-menu";

/**
 * The registered controls that the Agent tab's composer and the New branch
 * dialog share, in the slots of the package's composer frame: the message
 * field over the foot, with the attach clip and its popover, the model menu
 * and the send controls. The field's placeholder names it, so it draws no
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
 * The clip of a drawing that draws the clip's popover: whether the popover
 * shows, and the drawing that a press on the clip leads to, the popover's
 * own or, from there, the drawing at rest.
 */
export interface ClipState {
  open: boolean;
  to: string;
}

/**
 * The popover's surface keeps 4px above and below its one line, 2px less
 * than its 6px around a menu's rows, so that it stays clear of the
 * composer's first line. The package's frame places the popover over the
 * clip, so the surface stands in the frame's flow, not at a place of its own.
 */
const popoverSurface: ViewStyle = {
  position: "relative",
  paddingVertical: 4,
};

/**
 * The clip's popover in the package's surface chrome, as the open select and
 * the session history draw it, around the package's one-line status:
 * "Coming soon".
 */
function SoonPopover() {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, popoverSurface]}>
      <AgentPopoverStatus>{copy.attachSoon}</AgentPopoverStatus>
    </View>
  );
}

/**
 * The attach clip, which attaches nothing: a press opens its popover, which
 * says "Coming soon", so no drawing shows an attached file. `clip` is the
 * drawing's clip that leads to another drawing.
 */
function AttachClip({
  instance,
  clip,
}: {
  instance: string;
  clip?: ClipState;
}) {
  return (
    <Action
      instance={instance}
      label={copy.attach}
      icon="attach"
      iconOnly
      tone="quiet"
      size="sm"
      {...(clip === undefined ? {} : { to: clip.to })}
    />
  );
}

/**
 * The model menu of a drawing that draws the open menu: whether the menu
 * shows, and the drawing that a press on its face leads to, the open menu's
 * own or, from there, the drawing at rest.
 */
export interface MenuState {
  open: boolean;
  to: string;
  /**
   * The open menu that the drawing draws, such as the menu with
   * favourites. Without it, the open menu lists the models, then the
   * efforts.
   */
  popover?: ReactNode;
}

/**
 * The face and the open menu stand in one box, which the open menu takes
 * its place from.
 */
const menuAnchor: ViewStyle = { position: "relative", flexShrink: 0 };

/** What a face shows: the model and the effort, and its name. */
function faceWords(choice?: ModelChoice) {
  return choice === undefined
    ? { model: copy.model, effort: copy.effort, name: copy.modelName }
    : {
        model: modelLabel(choice),
        effort: effortLabels[choice.effort],
        name: modelMenuCopy.face(choice),
      };
}

/**
 * The model menu: the package's face of the model, its effort in muted ink
 * and the menu's chevron, named by the model and the effort, with Opus at
 * High first, or `choice` where the drawing gives one from the model list.
 * `menu` is the drawing's menu that leads to another drawing, and draws the
 * open menu above the face while it shows.
 */
function ModelMenu({
  instance,
  menu,
  choice,
}: {
  instance: string;
  menu?: MenuState;
  choice?: ModelChoice;
}) {
  const words = faceWords(choice);
  const face = (
    <Action
      instance={instance}
      label={words.name}
      tone="quiet"
      size="sm"
      singleLine
      content={
        <AgentModelFace
          chevron={<AgentGlyph name="chevron" size={12} />}
          effort={words.effort}
          model={words.model}
        />
      }
      {...(menu === undefined ? {} : { to: menu.to })}
    />
  );
  if (menu === undefined) return face;
  return (
    <View style={menuAnchor}>
      {face}
      {menu.open && (menu.popover ?? <ModelMenuPopover />)}
    </View>
  );
}

/**
 * The package's composer frame with the registered controls of one
 * composer, whose instance keys start with `prefix`: the field, the clip
 * with its popover while that shows, the model menu, open while `menu` says
 * so and showing `choice`, and `end`, the send controls at the foot's end.
 */
export function ComposerFrame({
  prefix,
  frame,
  field,
  clip,
  menu,
  choice,
  end,
}: {
  prefix: string;
  frame: AgentComposerFrame;
  field: ReactNode;
  clip?: ClipState;
  menu?: MenuState;
  choice?: ModelChoice;
  end: ReactNode;
}) {
  return (
    <AgentComposer
      frame={frame}
      field={field}
      attach={
        <AttachClip
          instance={prefix + "-attach"}
          {...(clip === undefined ? {} : { clip })}
        />
      }
      popover={clip?.open === true ? <SoonPopover /> : undefined}
      model={
        <ModelMenu
          instance={prefix + "-model"}
          {...(menu === undefined ? {} : { menu })}
          {...(choice === undefined ? {} : { choice })}
        />
      }
      end={end}
    />
  );
}
