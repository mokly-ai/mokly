import { useCallback, useEffect, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import type { ApiError } from "../api/errors";

import { createRequestSequence } from "./request-sequence";
import type { RequestSequence } from "./request-sequence";
import {
  blurSuggestedValue,
  createSuggestedValue,
  editSuggestedValue,
  editedSuggestedValue,
  focusSuggestedValue,
  shownSuggestedValue,
  updateAutomaticValue,
} from "./suggested-value";
import type { SuggestedValue } from "./suggested-value";

export type SlugSuggestionState =
  | { status: "idle" | "loading" }
  | { status: "ready"; value: string }
  | { status: "error"; error: ApiError };

/** Read an API-derived slug suggestion and discard every stale response. */
export function useSlugSuggestion(
  source: string,
  load: () => Promise<string>,
): { state: SlugSuggestionState; reload: () => void } {
  const [state, setState] = useState<SlugSuggestionState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(load);
  const sequence = useRef<RequestSequence | undefined>(undefined);
  sequence.current ??= createRequestSequence();
  useEffect(() => {
    latest.current = load;
  });

  useEffect(() => {
    if (source.trim().length === 0) {
      sequence.current?.invalidate();
      setState({ status: "idle" });
      return;
    }
    const isLatest = sequence.current?.next() ?? (() => false);
    setState({ status: "loading" });
    latest
      .current()
      .then((value) => {
        if (isLatest()) setState({ status: "ready", value });
      })
      .catch((caught: unknown) => {
        if (!isLatest()) return;
        setState({
          status: "error",
          error: asApiError(caught) ?? unexpectedError(),
        });
      });
    return () => sequence.current?.invalidate();
  }, [source, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
}

/**
 * A suggestion-backed field whose manual ownership changes synchronously.
 *
 * Focus snapshots the DOM value into a separate state layer. A suggestion that
 * was already queued before focus may still commit, but remains hidden behind
 * that snapshot and cannot reset the selection before the input event arrives.
 * `restored` is a value the reader edited earlier, which the field opens with
 * as the reader's own.
 */
export function useSuggestedSlug(
  source: string,
  load: () => Promise<string>,
  restored?: string,
): {
  value: string;
  edit: (value: string) => void;
  focus: (value: string) => void;
  blur: () => void;
  edited: boolean;
  state: SlugSuggestionState;
  reload: () => void;
} {
  const suggestion = useSlugSuggestion(source, load);
  const [values, setValues] = useState<SuggestedValue>(() => {
    const initial = createSuggestedValue();
    return restored === undefined
      ? initial
      : editSuggestedValue(initial, restored);
  });

  useEffect(() => {
    const state = suggestion.state;
    if (state.status === "ready") {
      setValues((current) => updateAutomaticValue(current, state.value));
    }
    if (state.status === "idle") {
      setValues((current) => updateAutomaticValue(current, ""));
    }
  }, [suggestion.state]);

  const edit = useCallback(
    (next: string) => setValues((current) => editSuggestedValue(current, next)),
    [],
  );
  const focus = useCallback(
    (observed: string) =>
      setValues((current) => focusSuggestedValue(current, observed)),
    [],
  );
  const blur = useCallback(
    () => setValues((current) => blurSuggestedValue(current)),
    [],
  );
  return {
    ...suggestion,
    value: shownSuggestedValue(values),
    edit,
    focus,
    blur,
    edited: editedSuggestedValue(values),
  };
}
