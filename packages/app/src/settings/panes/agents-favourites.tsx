import { SortableList, applySortableMove } from "@firna/ui/sortable-list";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Section } from "../../components/page-parts";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import { writeFailure } from "../../components/write-failure";
import type {
  AgentChoice,
  AgentModels,
  ListedModel,
} from "../../data/agent-models";
import type {
  FavouriteItem,
  FavouritesEdit,
  FavouritesSave,
  FavouritesSaves,
} from "../../data/favourites-saves";
import { agentOf } from "../../viewer/agent/model";
import type { ModelChoice } from "../../viewer/agent/model";

import { FavouriteRow, favouriteName } from "./favourite-row";
import { AddFavourite } from "./favourites-add";
import { favouritesCopy } from "./favourites-copy";
import {
  addedFavourite,
  favouriteLimit,
  keptFavourites,
  newFavouriteItem,
  withRowIds,
} from "./favourites-rules";

/**
 * The Favourites section of the personal Agents pane, under Logins: up to
 * five choices of a model and an effort that the model menu lists first, in
 * this order (`settings-dialog-agents.md`, "Favourites"). It is the only
 * place that adds, orders and removes them. Each move, removal and pick saves
 * the whole list at once, through the member's one owner of the saves in
 * `data/favourites-saves.ts`, and the section shows the list that it sends
 * until the account answers. One save runs at a time: while it runs, the
 * pressed control keeps its place with its working word, a moved row's
 * handle keeps the focus and refuses a move, the other controls are off,
 * and a screen reader hears the change once. A failed save shows the list
 * that the account saved, with the cause above it and the reference beneath
 * it, also when it failed after the section closed.
 */

const copy = favouritesCopy;

/** The width of Add a favourite at a section row's size, in px. */
const addWidth = 136;

/** A row's ID, which names it to the sortable list. */
const itemId = (item: FavouriteItem) => item.id;

/**
 * The rows that the section shows: the rows of the save that runs, or the
 * saved list. A row of the saved list keeps the ID of the row that the
 * section showed last with its model and effort, so the answer to a save
 * keeps each row, and its focus, in place.
 */
function useShownItems(
  saved: readonly AgentChoice[],
  saving: readonly FavouriteItem[] | undefined,
): FavouriteItem[] {
  const last = useRef<readonly FavouriteItem[]>([]);
  const fromSaved = useMemo(() => withRowIds(last.current, saved), [saved]);
  const shown = useMemo(
    () => (saving === undefined ? fromSaved : [...saving]),
    [saving, fromSaved],
  );
  useLayoutEffect(() => {
    last.current = shown;
  });
  return shown;
}

export function FavouritesSection({
  list,
  saved,
  saves,
  onSave,
}: {
  list: AgentModels;
  /** The account's favourites, in the order of the menu. */
  saved: readonly AgentChoice[];
  /** The member's saves: the one that runs, and the last failure. */
  saves: FavouritesSaves;
  /** Start a save. Answers whether it started: none starts while one runs. */
  onSave: (save: FavouritesSave) => boolean;
}) {
  const { saving, failure } = saves;
  const off = saving !== undefined;
  const moving = saving?.edit === "move";
  const [taken, setTaken] = useState<string>();
  const [focusKey, setFocusKey] = useState<string>();
  const shown = useShownItems(saved, saving?.shown);
  const full = shown.length >= favouriteLimit;
  // The words of the row of the change whose save runs.
  const working = shown.find((item) => item.id === saving?.row);
  const workingName = working && favouriteName(list, working.choice);

  // The section shows and sends the same list: the first row of each model
  // and effort, at most five. A removed row stays in its place until the
  // account answers.
  const save = (edit: FavouritesEdit, row: string, edited: FavouriteItem[]) => {
    const next = keptFavourites(edited);
    setTaken(undefined);
    return onSave({
      shown: edit === "remove" ? shown : next,
      sent: next.map((item) => item.choice),
      edit,
      row,
    });
  };

  const add = (model: ListedModel) => {
    const added = addedFavourite(
      list,
      shown.map((item) => item.choice),
      model,
    );
    if (added === undefined) {
      setTaken(model.label);
      return;
    }
    const item = newFavouriteItem(added);
    if (save("add", item.id, [...shown, item])) setFocusKey(item.id);
  };
  const change = (id: string, choice: ModelChoice) =>
    save(
      "pick",
      id,
      shown.map((item) =>
        item.id === id
          ? {
              id,
              choice: {
                ...choice,
                // A hidden model keeps the favourite's own agent.
                agent: agentOf(list, choice.model) ?? item.choice.agent,
              },
            }
          : item,
      ),
    );
  const focused = useCallback(() => setFocusKey(undefined), []);

  const rows = (
    <SortableList
      accessibilityLabel={copy.section}
      items={shown}
      itemKey={itemId}
      itemLabel={(item) => favouriteName(list, item.choice)}
      // The moved row's handle stays on, so it keeps the focus, and refuses
      // a move while the save runs. Every other handle is off.
      itemDisabled={(item) => off && !(moving && saving.row === item.id)}
      handle="start"
      size="sm"
      onReorder={(move) => {
        if (off) return;
        save("move", move.key, applySortableMove(shown, move, itemId));
      }}
      renderItem={(item) => (
        <FavouriteRow
          list={list}
          favourite={item.choice}
          focus={focusKey === item.id}
          off={off}
          working={
            saving?.row === item.id && saving.edit !== "add"
              ? saving.edit
              : undefined
          }
          onFocused={focused}
          onChange={(choice) => change(item.id, choice)}
          onRemove={() =>
            save(
              "remove",
              item.id,
              shown.filter((row) => row.id !== item.id),
            )
          }
        />
      )}
    />
  );
  return (
    <Section
      title={copy.section}
      description={copy.intro}
      action={
        <AddFavourite
          list={list}
          full={full}
          off={off}
          adding={saving?.edit === "add" ? workingName : undefined}
          onPick={add}
        />
      }
    >
      {/* One failure frame for either state, so a refused first favourite
          shows its cause and reference above and beneath the empty line. */}
      {writeFailure(
        failure === undefined ? undefined : copy.notSaved,
        failure,
        shown.length === 0 ? (
          <p className="fo-note-detail">{copy.empty}</p>
        ) : (
          rows
        ),
      )}
      {taken !== undefined && (
        <p className="fo-note-detail" role="status">
          {copy.noFreeEffort(taken)}
        </p>
      )}
      {full && <p className="fo-note-detail">{copy.limit}</p>}
    </Section>
  );
}

/**
 * The section while the pane reads the logins, the favourites and the model
 * list together: its title and line stay as text, Add a favourite waits in
 * its box, and one bar stands for the list. The pane's one waiting region
 * holds it, so it names no wait of its own.
 */
export function FavouritesWait() {
  return (
    <Section
      title={copy.section}
      description={copy.intro}
      action={<ControlPlaceholder size="sm" width={addWidth} />}
    >
      <TextBar className="fo-note-detail" width="16em" />
    </Section>
  );
}
