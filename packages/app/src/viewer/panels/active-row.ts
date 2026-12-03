import { nextSelectableId } from "@firna/ui/dropdown";
import { useState } from "react";

/** The row that the reader chose, and the query that they chose it under. */
export interface ActiveRowChoice {
  query: string;
  id: string | undefined;
}

/**
 * A step through the listed rows: down to the next row, or up to the previous
 * one.
 */
export type RowStep = 1 | -1;

/**
 * The id of the active row among the listed ids, in their order: the chosen
 * row while the query is still the one it was chosen under and the row is
 * still listed, otherwise the first listed row, or `undefined` when no row is
 * listed.
 */
export function activeRowId(
  ids: readonly string[],
  choice: ActiveRowChoice,
  query: string,
): string | undefined {
  const kept =
    choice.query === query &&
    choice.id !== undefined &&
    ids.includes(choice.id);
  return kept ? choice.id : ids.at(0);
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
 * The row that a list's keys are on, among the ids it lists for `query`, in
 * their order. It starts on `start`, and a step chooses the row it moves to
 * under the query of that moment, so a new query makes its first row active.
 */
export function useActiveRow(
  ids: readonly string[],
  query: string,
  start: string | undefined,
): { active: string | undefined; step: (step: RowStep) => void } {
  const [choice, setChoice] = useState<ActiveRowChoice>({ query, id: start });
  const step = (by: RowStep) =>
    setChoice((chosen) => ({
      query,
      id: steppedRowId(ids, activeRowId(ids, chosen, query), by),
    }));
  return { active: activeRowId(ids, choice, query), step };
}
