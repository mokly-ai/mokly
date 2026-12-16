import { useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { View } from "react-native";

import { AgentModelFace, AgentPopoverStatus } from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { Pending } from "../../components/page-parts";
import { ControlPlaceholder } from "../../components/placeholders";
import { PopoverSurface } from "../../components/popover-surface";
import { SubmenuMenu } from "../../components/submenu-menu";
import type { SessionAgent } from "../../data/agent-sessions";
import { useCompact } from "../../layout/viewport";

import { composerCopy } from "./copy";
import { listedModel, shownFavourites } from "./model";
import type { ModelChoice } from "./model";
import { modelCopy } from "./model-copy";
import { effortWords, modelMenuRows } from "./model-menu";
import type { ModelSource } from "./use-agent-models";

/**
 * The controls of a composer's foot that the Agent tab and the New branch
 * dialog share: the attach clip with its popover, and the model menu.
 */

/** The width of the face while the model list is read, as the catalogue's. */
const faceWidth = 112;

/**
 * The model menu: its face shows the chosen model and effort, and it opens
 * above the composer's foot with the favourites, All models and Effort, as
 * `viewer-chrome-agent-model-menu.md` gives them. A pick closes the menu.
 * While the model list is read, the face waits. Without the list, the
 * composer has no face, and each message runs at the default of its
 * session's agent.
 */
export interface ModelMenuProps {
  source: ModelSource;
  /** The place's choice, once the model list is read. */
  choice: ModelChoice | undefined;
  /** The agent of a session with messages; a draft and the dialog have none. */
  sessionAgent: SessionAgent | undefined;
  /** A pick: the new choice, and whether it opens a new session. */
  onPick: (choice: ModelChoice, newSession: boolean) => void;
}

export function ModelMenu({
  source,
  choice,
  sessionAgent,
  onPick,
}: ModelMenuProps) {
  const anchor = useRef<View>(null);
  const compact = useCompact();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const list = source.list;
  // The face waits for the model list, and a session's tab also for its
  // log, whose newest turn gives the tab's first choice.
  if (list.status === "loading" || (list.status === "ready" && !choice))
    return (
      <Pending label={modelCopy.reading} labelMode="screen-reader-only">
        <ControlPlaceholder size="sm" width={faceWidth} />
      </Pending>
    );
  if (list.status === "error" || choice === undefined) return null;
  const models = list.value;
  const label = listedModel(models, choice.model)?.label ?? choice.model;
  const effort = effortWords(choice.effort);
  const rows = modelMenuRows({
    list: models,
    favourites: shownFavourites(models, source.favourites),
    choice,
    sessionAgent,
    onPick,
  });
  return (
    <>
      <Action
        label={modelCopy.face(label, effort)}
        tone="quiet"
        size="sm"
        singleLine
        hasPopup="menu"
        expanded={open}
        buttonRef={anchor}
        onPress={() => setOpen((current) => !current)}
        content={
          <AgentModelFace
            model={label}
            effort={effort}
            chevron={<AgentIcon name="chevron" size={12} />}
          />
        }
      />
      <SubmenuMenu
        label={modelCopy.menu}
        anchorRef={anchor}
        open={open}
        onClose={close}
        entries={rows.entries}
        submenus={rows.submenus}
        back={modelCopy.back}
        compact={compact}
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
