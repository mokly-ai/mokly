import { ResponsiveMenu } from "@firna/ui/popover";
import { useMemo, useRef, useState } from "react";
import type { View } from "react-native";

import { AgentModelFace } from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";

import { composerCopy } from "./copy";
import { modelMenuEntries, modelMenuLabel } from "./model";
import type { ModelChoice } from "./model";

/**
 * The controls of a composer's foot that the Agent tab and the New branch
 * dialog share: the attach clip and the model menu.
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
 * The attach clip, which opens the device's file picker for one or more
 * files. `accept` limits the types that the picker offers.
 */
export function AttachClip({
  label,
  accept,
  disabled,
  onFiles,
  testID,
}: {
  label: string;
  accept?: string;
  disabled: boolean;
  onFiles: (files: readonly File[]) => void;
  /** The start of the test IDs of the clip and of its file input. */
  testID: string;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <Action
        label={label}
        icon="attach"
        iconOnly
        tone="quiet"
        size="sm"
        disabled={disabled}
        onPress={() => picker.current?.click()}
        testID={testID + "-attach"}
      />
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept={accept}
        data-testid={testID + "-files"}
        onChange={({ currentTarget }) => {
          onFiles([...(currentTarget.files ?? [])]);
          // The same file can be picked again after its removal.
          currentTarget.value = "";
        }}
      />
    </>
  );
}
