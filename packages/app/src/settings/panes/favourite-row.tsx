import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { View } from "react-native";

import { Action } from "../../components/action";
import { TrailLabel } from "../../components/action-label";
import { PendingName } from "../../components/pending-name";
import { SubmenuMenu } from "../../components/submenu-menu";
import type { AgentChoice, AgentModels } from "../../data/agent-models";
import type { FavouritesEdit } from "../../data/favourites-saves";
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
 *
 * While a save runs, the row of the change keeps its place and shows the
 * work: a removed row stays greyed with Removing… on its ×, a picked row
 * says Saving… on its picker, and a moved row says Saving… beside its
 * picker, because its handle has no words, and its handle keeps the focus. A screen reader hears the change
 * once. Every other control of the row is off.
 */

/** A row's picker and ×, side by side. */
const rowLine = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
} as const;

/** The picker, and a moved row's working word beside it. */
const rowStart = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  flexShrink: 1,
  minWidth: 0,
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
  off,
  working,
  onFocused,
  onChange,
  onRemove,
}: {
  list: AgentModels;
  favourite: AgentChoice;
  /** Whether the keyboard's focus moves to the picker, after an add. */
  focus: boolean;
  /** Whether a save runs, which turns the row's controls off. */
  off: boolean;
  /** The change of this row whose save runs, if any. */
  working: FavouritesEdit | undefined;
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
  const name = favouriteName(list, favourite);
  const removing = working === "remove";

  // The focus moves once the picker is on, after the save of the add.
  useEffect(() => {
    if (!focus || off) return;
    picker.current?.focus();
    onFocused();
  }, [focus, off, onFocused]);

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
        <View style={rowStart}>
          <div className="fo-row-menu" style={pickerBox}>
            <Action
              label={
                working === "pick"
                  ? favouritesCopy.saving
                  : modelCopy.face(model, effort)
              }
              tone="quiet"
              size="sm"
              hasPopup="menu"
              expanded={open}
              buttonRef={picker}
              write={{ working: working === "pick", sendable: true }}
              operation={favouritesCopy.savingHeard(name)}
              disabled={off}
              onPress={() => setOpen((current) => !current)}
              content={
                <TrailLabel
                  label={model}
                  trail={effort}
                  tone="quiet"
                  size="sm"
                  greyed={hidden || removing}
                />
              }
            />
            <SubmenuMenu
              label={modelCopy.menu}
              anchorRef={picker}
              open={open && !off}
              onClose={close}
              entries={rows.entries}
              submenus={rows.submenus}
              back={modelCopy.back}
              compact={compact}
            />
          </div>
          {working === "move" && (
            <>
              <span className="fo-note-detail">{favouritesCopy.saving}</span>
              <PendingName label={favouritesCopy.movingHeard(name)} hidden />
            </>
          )}
        </View>
        <Action
          label={
            removing ? favouritesCopy.removing : favouritesCopy.remove(name)
          }
          icon="close"
          iconOnly={!removing}
          tone="quiet"
          size="sm"
          write={{ working: removing, sendable: true }}
          operation={favouritesCopy.removingHeard(name)}
          disabled={off}
          onPress={onRemove}
        />
      </View>
      {hidden && <HiddenLine model={favourite.model} />}
    </View>
  );
}

/** The picker yields its width before ×, which keeps its place. */
const pickerBox: CSSProperties = { minWidth: 0 };
