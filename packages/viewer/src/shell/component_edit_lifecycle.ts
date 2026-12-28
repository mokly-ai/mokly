/**
 * The lifecycle rules of live prop edits, outside React: the debounce, one
 * active render per edit owner, cancellation, the revision fence on results,
 * and the rerender after a context or capability change.
 */

import { useEffect, useRef } from "react";

import type { ComponentRenderSuccess } from "../components/render_types.js";
import type { GeneratedComponentView } from "../components/views.js";

import { controlViewKey } from "./component_controls_state.js";
import {
  checkedEdits,
  dueChecks,
  withoutGone,
} from "./component_edit_checks.js";
import {
  hasEdits,
  withoutPreviews,
  type ComponentEdits,
} from "./component_edits.js";
import type { ComponentSchemas } from "./component_instance_target.js";
import type { ControlTarget } from "./control_values.js";
import type { TemporaryPreviews } from "./data_context.js";

/** Text and number edits wait this long; boolean and select edits do not. */
export const EDIT_DEBOUNCE_MS = 150;

/** One render the owner started; it stays current until the next cancel. */
export interface EditOperation {
  readonly signal: AbortSignal;
  current(): boolean;
}

/**
 * One edit owner's pending and active render. A new edit, navigation,
 * reset, a context change and unmount cancel both, so a superseded render
 * never settles the editor and cancellation never leaves a loading state.
 */
export class EditLifecycle {
  #timer: ReturnType<typeof setTimeout> | undefined;
  #active: AbortController | undefined;
  #sequence = 0;

  /** Submit now, or after the debounce; an earlier pending submit is dropped. */
  schedule(immediate: boolean, submit: () => void): void {
    this.cancel();
    if (immediate) submit();
    else this.#timer = setTimeout(submit, EDIT_DEBOUNCE_MS);
  }

  /** Start one render; it is current until the next `cancel` or `begin`. */
  begin(): EditOperation {
    this.#active?.abort();
    const controller = new AbortController();
    const operation = this.#sequence;
    this.#active = controller;
    return {
      signal: controller.signal,
      current: () => !controller.signal.aborted && operation === this.#sequence,
    };
  }

  /** Drop the pending submit and abort the active render. */
  cancel(): void {
    this.#sequence += 1;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#active?.abort();
    this.#active = undefined;
  }
}

/** A render result is accepted only for the installed revision. */
export function acceptedRender(
  results: readonly (readonly [string, ComponentRenderSuccess])[],
  installed: TemporaryPreviews | undefined,
): boolean {
  return (
    installed !== undefined &&
    results.every(([, result]) => result.revision === installed.revision)
  );
}

/**
 * The identity of the views an edit renders and of the capability that
 * renders them: a revision adoption or a `live.generation` change alters it.
 */
export function editContextKey(
  contexts: readonly GeneratedComponentView[],
  previews: TemporaryPreviews | undefined,
): string {
  return `${contexts.map(controlViewKey).join("|")}\u0000${
    previews?.generation ?? ""
  }/${previews?.revision ?? ""}/${previews?.deploymentId ?? ""}`;
}

/**
 * Rerender the current edited props when the views or the capability
 * changed, so a 409 or a new render generation recovers without a new edit.
 * No previous key means that nothing could render the edits before.
 */
export function shouldRerender(
  previousKey: string | undefined,
  key: string,
  dirty: boolean,
  editable: boolean,
): boolean {
  return previousKey !== key && dirty && editable;
}

/**
 * Check the edits again and render them, when the context key changes while
 * the form holds an edit, when the props of the entry can be edited again,
 * such as after its file arrived, and when the new schema of an edited component
 * arrives, fails to load, or is gone. The edit of a component that is gone goes
 * also while nothing can render.
 */
export function useContextRerender({
  apply,
  contextKey,
  editable,
  edits,
  entry,
  schemas,
  update,
}: {
  apply(next: ComponentEdits, immediate: boolean, again: boolean): void;
  contextKey: string;
  editable: boolean;
  edits: ComponentEdits;
  entry: ControlTarget | undefined;
  schemas: ComponentSchemas;
  update(change: (edits: ComponentEdits) => ComponentEdits): void;
}): void {
  const shown = useRef({ entry, schemas });
  shown.current = { entry, schemas };
  const due = dueChecks(edits, schemas);
  const previousContext = useRef<string | undefined>(contextKey);
  const previousDue = useRef(due);
  useEffect(() => {
    const previous = previousContext.current;
    previousContext.current = editable ? contextKey : undefined;
    if (!editable) {
      const listed = withoutGone(edits, shown.current.schemas);
      if (listed !== edits) update(() => withoutPreviews(listed));
      return;
    }
    const changed = previousDue.current !== due && due !== "";
    previousDue.current = due;
    if (
      !changed &&
      !shouldRerender(previous, contextKey, hasEdits(edits), editable)
    )
      return;
    apply(
      checkedEdits(edits, shown.current.entry, shown.current.schemas),
      true,
      true,
    );
  }, [apply, contextKey, due, editable, edits, update]);
}
