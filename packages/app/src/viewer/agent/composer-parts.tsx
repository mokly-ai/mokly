import { ResponsiveMenu } from "@firna/ui/popover";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { View } from "react-native";

import { AgentModelFace, AgentPopoverStatus } from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { PopoverSurface } from "../../components/popover-surface";

import { composerCopy } from "./copy";
import { choiceKey, modelChoices } from "./model";
import type { ModelChoice } from "./model";

/**
 * The controls of a composer's foot that the Agent tab and the New branch
 * dialog share: the attach clip with its popover, and the model menu.
 */

/** The model menu: the chosen model and effort, and the choices it offers. */
export function ModelMenu({
  choice,
  onChoose,
}: {
  choice: ModelChoice;
  onChoose: (choice: ModelChoice) => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const label = composerCopy.model(choice.name, choice.effortName);
  const entries = useMemo(
    () =>
      modelChoices.map((offered) => ({
        id: choiceKey(offered),
        label: offered.name,
        secondary: offered.effortName,
        type: "item" as const,
        selected: choiceKey(offered) === choiceKey(choice),
        onPress: () => onChoose(offered),
      })),
    [choice, onChoose],
  );
  return (
    <>
      <Action
        label={label}
        tone="quiet"
        size="sm"
        singleLine
        hasPopup="menu"
        expanded={open}
        buttonRef={anchor}
        onPress={() => setOpen((current) => !current)}
        content={
          <AgentModelFace
            model={choice.name}
            effort={choice.effortName}
            chevron={<AgentIcon name="chevron" size={12} />}
          />
        }
      />
      <ResponsiveMenu
        label={label}
        anchorRef={anchor}
        open={open}
        onClose={() => setOpen(false)}
        entries={entries}
        align="start"
        minWidth={200}
        maxHeight={320}
      />
    </>
  );
}

/**
 * The attach clip and its popover, which says "Coming soon": a press opens or
 * closes the popover, and the clip attaches nothing. The composer's frame
 * places the clip in its foot and the popover above it.
 */
export function useAttachClip(): { clip: ReactNode; popover: ReactNode } {
  const [soon, setSoon] = useState(false);
  return {
    clip: (
      <Action
        label={composerCopy.attach}
        icon="attach"
        iconOnly
        tone="quiet"
        size="sm"
        expanded={soon}
        onPress={() => setSoon((current) => !current)}
      />
    ),
    popover: soon && (
      <PopoverSurface>
        <AgentPopoverStatus>{composerCopy.attachSoon}</AgentPopoverStatus>
      </PopoverSurface>
    ),
  };
}
