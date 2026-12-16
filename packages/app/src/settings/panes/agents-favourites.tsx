import { SortableList, applySortableMove } from "@firna/ui/sortable-list";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Section } from "../../components/page-parts";
import { ControlPlaceholder, TextBar } from "../../components/placeholders";
import { writeFailure } from "../../components/write-failure";
import { setAgentFavourites } from "../../data/agent-models";
import type {
  AgentChoice,
  AgentModels,
  ListedModel,
} from "../../data/agent-models";
import { agentOf } from "../../viewer/agent/model";
import type { ModelChoice } from "../../viewer/agent/model";
import { alwaysSendable, nothingToDo, useWrite } from "../write";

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
import type { FavouriteItem } from "./favourites-rules";

/**
 * The Favourites section of the personal Agents pane, under Logins: up to
 * five choices of a model and an effort that the model menu lists first, in
 * this order (`settings-dialog-agents.md`, "Favourites"). It is the only
 * place that adds, orders and removes them. Each move, removal and pick saves
 * the whole list at once, and the section shows the list that it sends until
 * the account answers. A failed save shows the list of the last save that the
 * account took, with the cause above it and the reference beneath it.
 */

const copy = favouritesCopy;

/** The width of Add a favourite at a section row's size, in px. */
const addWidth = 136;

/** A row's ID, which names it to the sortable list. */
const itemId = (item: FavouriteItem) => item.id;

/**
 * The rows that the section shows: the list that a save sends, or the saved
 * list. A row of the saved list keeps the ID of the row that the section
 * showed last with its model and effort, so the answer to a save keeps each
 * row, and its focus, in place.
 */
function useShownItems(
  saved: readonly AgentChoice[],
  sending: FavouriteItem[] | undefined,
): FavouriteItem[] {
  const last = useRef<readonly FavouriteItem[]>([]);
  const fromSaved = useMemo(() => withRowIds(last.current, saved), [saved]);
  const shown = sending ?? fromSaved;
  useLayoutEffect(() => {
    last.current = shown;
  });
  return shown;
}

export function FavouritesSection({
  list,
  saved,
  onSaved,
  onSettled,
}: {
  list: AgentModels;
  /** The account's favourites, in the order of the menu. */
  saved: readonly AgentChoice[];
  /**
   * The list that the account saved, from the answer to each save that it
   * took, also while a later change waits to be sent.
   */
  onSaved: (favourites: AgentChoice[]) => void;
  /** The saves of a run of changes ended, after the account took one. */
  onSettled: () => void;
}) {
  const write = useWrite(nothingToDo, alwaysSendable);
  // The list that a save sends, which the section shows until the answer.
  const [sending, setSending] = useState<FavouriteItem[]>();
  // A change made while a save runs, which the section sends after it.
  const queued = useRef<FavouriteItem[]>(undefined);
  const busy = useRef(false);
  const [taken, setTaken] = useState<string>();
  const [focusKey, setFocusKey] = useState<string>();
  const shown = useShownItems(saved, sending);
  const full = shown.length >= favouriteLimit;

  // The section shows and sends the same list: the first row of each model
  // and effort, at most five.
  const save = (edited: FavouriteItem[]) => {
    const next = keptFavourites(edited);
    setTaken(undefined);
    setSending(next);
    if (busy.current) {
      queued.current = next;
      return;
    }
    busy.current = true;
    // Each answer is the saved list, so a later failure shows it.
    let took = false;
    void write
      .run(async () => {
        let sent = next;
        for (;;) {
          const answer = await setAgentFavourites(
            sent.map((item) => item.choice),
          );
          took = true;
          onSaved(answer);
          const after = queued.current;
          queued.current = undefined;
          if (after === undefined) return;
          sent = after;
        }
      })
      .finally(() => {
        busy.current = false;
        queued.current = undefined;
        setSending(undefined);
        if (took) onSettled();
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
    setFocusKey(item.id);
    save([...shown, item]);
  };
  const change = (id: string, choice: ModelChoice) =>
    save(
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
      handle="start"
      size="sm"
      onReorder={(move) => save(applySortableMove(shown, move, itemId))}
      renderItem={(item) => (
        <FavouriteRow
          list={list}
          favourite={item.choice}
          focus={focusKey === item.id}
          onFocused={focused}
          onChange={(choice) => change(item.id, choice)}
          onRemove={() => save(shown.filter((row) => row.id !== item.id))}
        />
      )}
    />
  );
  return (
    <Section
      title={copy.section}
      description={copy.intro}
      action={<AddFavourite list={list} full={full} onPick={add} />}
    >
      {/* One failure frame for either state, so a refused first favourite
          shows its cause and reference above and beneath the empty line. */}
      {writeFailure(
        write.error === undefined ? undefined : copy.notSaved,
        write.error,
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
