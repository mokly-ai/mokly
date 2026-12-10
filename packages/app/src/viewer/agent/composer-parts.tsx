import { ResponsiveMenu } from "@firna/ui/popover";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { View } from "react-native";

import { AgentModelFace, AgentPopoverStatus } from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { PopoverSurface } from "../../components/popover-surface";

import { composerCopy } from "./copy";
import { modelMenuEntries, modelMenuLabel } from "./model";
import type { ModelChoice } from "./model";

/**
 * The controls of a composer's foot that the Agent tab and the New branch
 * dialog share: the attach clip with its popover, and the model menu.
 */

/**
 * The model menu: its face shows the chosen model and effort, and it opens
 * above the composer's foot with the models, then the efforts, the chosen
 * ones marked. A pick changes its own part of the choice and closes the
 * menu.
 */
export function ModelMenu({
  choice,
  onChoose,
}: {
  choice: ModelChoice;
  onChoose: (choice: ModelChoice) => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const label = modelMenuLabel(choice);
  const entries = useMemo(
    () => modelMenuEntries(choice, onChoose),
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
            model={composerCopy.models[choice.model]}
            effort={composerCopy.efforts[choice.effort]}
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
        maxHeight={400}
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
