import { nextSelectableId } from "@firna/ui/dropdown";
import { useState } from "react";

/**
 * A step through the listed rows: down to the next row, or up to the previous
 * one.
 */
export type RowStep = 1 | -1;

/**
 * Who chose the active row, under the query of that moment: nobody yet, so it
 * follows the caller's start row, or the reader, whose last step chose a row
 * and whose last edit chose none, which leaves the first row active.
 */
export type ActiveRowChoice =
  { query: string; by: "start" } | { query: string; by: "reader"; id?: string };

/** Where an open shows the row's address: in this tab, or in a new one. */
export type RowTab = "same" | "new";

/**
 * What a key press in a list's search does to its rows: a step, an open, or
 * a reserved key, which does nothing.
 */
export type RowKeyAction =
  | { kind: "step"; step: RowStep }
  | { kind: "open"; tab: RowTab }
  | { kind: "reserved" };

/**
 * The id of the active row among the listed ids, in their order: the start
 * row while nobody has chosen, else the row that the reader chose, as long as
 * that row is listed. Otherwise the first listed row, or `undefined` when no
 * row is listed.
 */
export function activeRowId(
  ids: readonly string[],
  choice: ActiveRowChoice,
  start: string | undefined,
): string | undefined {
  const chosen = choice.by === "start" ? start : choice.id;
  return chosen !== undefined && ids.includes(chosen) ? chosen : ids.at(0);
}

/**
 * The choice under `query`: the same choice while the query is the one it was
 * made under, otherwise the reader's edit, which leaves the first row active.
 * Every change of the query counts, also back to an earlier query.
 */
export function queriedChoice(
  choice: ActiveRowChoice,
  query: string,
): ActiveRowChoice {
  return choice.query === query ? choice : { query, by: "reader" };
}

/** The reader's choice of the row `step` rows on from the active row. */
export function steppedChoice(
  ids: readonly string[],
  choice: ActiveRowChoice,
  start: string | undefined,
  step: RowStep,
): ActiveRowChoice {
  const from = activeRowId(ids, choice, start);
  return {
    query: choice.query,
    by: "reader",
    id: steppedRowId(ids, from, step),
  };
}

/**
 * The id `step` rows on from `from` among the listed ids, wrapping at both
 * ends. With no `from`, or a `from` that is not listed, a step down gives the
 * first row and a step up the last. `undefined` when no row is listed.
 */
export function steppedRowId(
  ids: readonly string[],
  from: string | undefined,
  step: RowStep,
): string | undefined {
  const items = ids.map((id) => ({ id }));
  return nextSelectableId(items, from ?? null, step) ?? undefined;
}

/**
 * Whether an input method composes during the press, so a key commits a
 * candidate rather than acting on the rows.
 */
function composing(press: { key: string }): boolean {
  return (
    ("isComposing" in press && press.isComposing === true) ||
    ("keyCode" in press && press.keyCode === 229)
  );
}

/** The modifier keys that the press holds. */
function heldKeys(press: { key: string }): {
  shift: boolean;
  alt: boolean;
  control: boolean;
  meta: boolean;
} {
  return {
    shift: "shiftKey" in press && press.shiftKey === true,
    alt: "altKey" in press && press.altKey === true,
    control: "ctrlKey" in press && press.ctrlKey === true,
    meta: "metaKey" in press && press.metaKey === true,
  };
}

/**
 * What a key press in a list's search does to its rows. A plain arrow steps,
 * and an arrow with a modifier is the field's own text command, such as a
 * selection, so it does nothing here. A plain Enter opens the active row in
 * this tab, and Enter with Meta or Control opens it in a new tab, as a
 * Command-click on its link does. Enter with Shift or Alt is reserved and
 * does nothing, because a Shift-click opens a link in a new window, so an
 * open in this tab could leave the publication that the reader meant to
 * keep. No key acts while an input method composes. The field hands over the
 * browser's keyboard event, whose flags its typed key data leaves out, so
 * they are read only where the event carries them.
 */
export function rowKeyAction(press: { key: string }): RowKeyAction | undefined {
  if (composing(press)) return undefined;
  const held = heldKeys(press);
  if (press.key === "Enter") {
    if (held.shift || held.alt) return { kind: "reserved" };
    return { kind: "open", tab: held.meta || held.control ? "new" : "same" };
  }
  if (press.key !== "ArrowDown" && press.key !== "ArrowUp") return undefined;
  if (held.shift || held.alt || held.control || held.meta) return undefined;
  return { kind: "step", step: press.key === "ArrowDown" ? 1 : -1 };
}

/**
 * The HTML id of the row with `key` in a list whose element ids start with
 * `prefix`, the list's own `useId()`, for both the row and the search that
 * names it as its active descendant. Each key gives its own id, and no id
 * holds whitespace, whatever the key holds.
 */
export function rowElementId(prefix: string, key: string): string {
  return prefix + encodeURIComponent(key);
}

/**
 * The row that a list's keys are on, among the ids it lists for `query`, in
 * their order. Until the reader moves or edits, it is the latest `start` row.
 * Each edit of the query, also back to an earlier query, makes the first row
 * active, and each step moves from the active row. Both end the following of
 * `start`.
 */
export function useActiveRow(
  ids: readonly string[],
  query: string,
  start: string | undefined,
): { active: string | undefined; step: (step: RowStep) => void } {
  const [held, setHeld] = useState<ActiveRowChoice>({ query, by: "start" });
  // The edit is kept at once, so an earlier query never brings back the row
  // that the reader chose under it.
  const choice = queriedChoice(held, query);
  if (choice !== held) setHeld(choice);
  const step = (by: RowStep) =>
    setHeld((chosen) =>
      steppedChoice(ids, queriedChoice(chosen, query), start, by),
    );
  return { active: activeRowId(ids, choice, start), step };
}
