import type { DropdownListEntry } from "@firna/ui/dropdown";
import { useCallback, useMemo, useRef, useState } from "react";
import type { View } from "react-native";

import { Action } from "../../components/action";
import type { AgentModels, ListedModel } from "../../data/agent-models";
import { modelGroups } from "../../viewer/agent/model-menu";
import { SheetMenu } from "../sheet-menu";

import { favouritesCopy } from "./favourites-copy";

/**
 * Add a favourite and its list: every model of the model list, in one group
 * for each agent, as All models shows them, with no mark and no efforts. A
 * computer opens the list below the button, and a phone in a sheet. The
 * button is off while the section holds the most favourites.
 */
export function AddFavourite({
  list,
  full,
  onPick,
}: {
  list: AgentModels;
  /** Whether the section holds the most favourites. */
  full: boolean;
  onPick: (model: ListedModel) => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const entries = useMemo(
    () =>
      modelGroups(list, (model): DropdownListEntry => ({
        id: "model:" + model.model,
        label: model.label,
        type: "item",
        onPress: () => {
          setOpen(false);
          onPick(model);
        },
      })),
    [list, onPick],
  );
  return (
    <div className="fo-row-menu">
      <Action
        label={favouritesCopy.add}
        icon="start"
        size="sm"
        hasPopup="menu"
        expanded={open}
        disabled={full}
        buttonRef={anchor}
        onPress={() => setOpen((current) => !current)}
      />
      <SheetMenu
        label={favouritesCopy.add}
        title={favouritesCopy.add}
        anchorRef={anchor}
        open={open && !full}
        onClose={close}
        entries={entries}
        maxHeight={400}
        testID="favourites-add"
      />
    </div>
  );
}
