import { SortableList, applySortableMove } from "@firna/ui/sortable-list";
import { useCallback, useRef, useState } from "react";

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
  favouriteKey,
  favouriteLimit,
} from "./favourites-rules";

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
  const [sending, setSending] = useState<AgentChoice[]>();
  // A change made while a save runs, which the section sends after it.
  const queued = useRef<AgentChoice[]>(undefined);
  const busy = useRef(false);
  const [taken, setTaken] = useState<string>();
  const [focusKey, setFocusKey] = useState<string>();
  const shown = sending ?? [...saved];
  const full = shown.length >= favouriteLimit;

  const save = (next: AgentChoice[]) => {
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
          const answer = await setAgentFavourites(sent);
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
    const added = addedFavourite(list, shown, model);
    if (added === undefined) {
      setTaken(model.label);
      return;
    }
    setFocusKey(favouriteKey(added));
    save([...shown, added]);
  };
  const change = (index: number, choice: ModelChoice) =>
    save(
      shown.map((favourite, at) =>
        at === index
          ? {
              ...choice,
              // A hidden model keeps the favourite's own agent.
              agent: agentOf(list, choice.model) ?? favourite.agent,
            }
          : favourite,
      ),
    );
  const focused = useCallback(() => setFocusKey(undefined), []);

  const rows = (
    <SortableList
      accessibilityLabel={copy.section}
      items={shown}
      itemKey={favouriteKey}
      itemLabel={(favourite) => favouriteName(list, favourite)}
      handle="start"
      size="sm"
      onReorder={(move) => save(applySortableMove(shown, move, favouriteKey))}
      renderItem={(favourite, index) => (
        <FavouriteRow
          list={list}
          favourite={favourite}
          focus={focusKey === favouriteKey(favourite)}
          onFocused={focused}
          onChange={(choice) => change(index, choice)}
          onRemove={() => save(shown.filter((_, at) => at !== index))}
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
