import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { View } from "react-native";

import { Action } from "../../components/action";
import { TrailLabel } from "../../components/action-label";
import { SubmenuMenu } from "../../components/submenu-menu";
import type { AgentChoice, AgentModels } from "../../data/agent-models";
import { useCompact } from "../../layout/viewport";
import { listedModel } from "../../viewer/agent/model";
import type { ModelChoice } from "../../viewer/agent/model";
import { modelCopy } from "../../viewer/agent/model-copy";
import { effortWords, modelMenuRows } from "../../viewer/agent/model-menu";

import { favouritesCopy } from "./favourites-copy";
import { isHidden } from "./favourites-rules";

/**
 * One favourite of the Favourites section: its picker, then ×. The sortable
 * list draws the row's handle. The picker names the model and its effort in
 * muted ink, and opens the model menu with no favourites, All models then
 * Effort, because the row sets one favourite. A hidden favourite draws its
 * picker greyed, and the picker still works, so a pick of a model of the
 * list shows the favourite in the menu again. A line under the row says why
 * the menu leaves it out.
 */

/** A row's picker and ×, side by side. */
const rowLine = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
} as const;

/** The model of a favourite in words: its label, or a hidden one's ID. */
export function favouriteModel(list: AgentModels, favourite: AgentChoice) {
  return listedModel(list, favourite.model)?.label ?? favourite.model;
}

/** A favourite in words: its model, then its effort. */
export function favouriteName(list: AgentModels, favourite: AgentChoice) {
  return favouriteModel(list, favourite) + " " + effortWords(favourite.effort);
}

/** The line under a hidden favourite, with its model ID as code. */
function HiddenLine({ model }: { model: string }) {
  return (
    <p className="fo-note-detail fo-favourite-hidden">
      {favouritesCopy.hidden.before}
      <code>{model}</code>
      {favouritesCopy.hidden.after}
    </p>
  );
}

export function FavouriteRow({
  list,
  favourite,
  focus,
  onFocused,
  onChange,
  onRemove,
}: {
  list: AgentModels;
  favourite: AgentChoice;
  /** Whether the keyboard's focus moves to the picker, after an add. */
  focus: boolean;
  onFocused: () => void;
  /** A pick in the picker: the favourite's new model and effort. */
  onChange: (choice: ModelChoice) => void;
  onRemove: () => void;
}) {
  const picker = useRef<View>(null);
  const compact = useCompact();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const hidden = isHidden(list, favourite);
  const model = favouriteModel(list, favourite);
  const effort = effortWords(favourite.effort);

  useEffect(() => {
    if (!focus) return;
    picker.current?.focus();
    onFocused();
  }, [focus, onFocused]);

  const rows = modelMenuRows({
    list,
    favourites: [],
    choice: favourite,
    sessionAgent: undefined,
    onPick: (choice) => onChange(choice),
  });
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <View style={rowLine}>
        <div className="fo-row-menu" style={pickerBox}>
          <Action
            label={modelCopy.face(model, effort)}
            tone="quiet"
            size="sm"
            hasPopup="menu"
            expanded={open}
            buttonRef={picker}
            onPress={() => setOpen((current) => !current)}
            content={
              <TrailLabel
                label={model}
                trail={effort}
                tone="quiet"
                size="sm"
                greyed={hidden}
              />
            }
          />
          <SubmenuMenu
            label={modelCopy.menu}
            anchorRef={picker}
            open={open}
            onClose={close}
            entries={rows.entries}
            submenus={rows.submenus}
            back={modelCopy.back}
            compact={compact}
          />
        </div>
        <Action
          label={favouritesCopy.remove(favouriteName(list, favourite))}
          icon="close"
          iconOnly
          tone="quiet"
          size="sm"
          onPress={onRemove}
        />
      </View>
      {hidden && <HiddenLine model={favourite.model} />}
    </View>
  );
}

/** The picker yields its width before ×, which keeps its place. */
const pickerBox: CSSProperties = { minWidth: 0 };
