import {
  useLayoutEffect,
  useRef,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";

import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import {
  bindLiveSelection,
  resumedSelection,
  selectedEntry,
  withSelectedEntry,
  type SelectedEntry,
} from "./live_selection.js";
import {
  sameSelectedEntry,
  sameSelection,
  selectionQuery,
} from "./selection.js";
import type { EmbeddedShellEnvironment } from "./store_host.js";
import { hostRoute, type PendingNavigation } from "./store_host_routes.js";
import type { ShellState } from "./store_state.js";

export interface PendingQuery {
  raw: string;
  selection: ViewerSelection;
}

/**
 * Install controlled props, and the changed defaults of a new source, and judge
 * each new live selection against the shell's index.
 */
export function useHostSelection({
  catalogue,
  commit,
  environment,
  interactive,
  pendingNavigation,
  pendingQuery,
  setState,
  state,
}: {
  catalogue: Catalogue;
  commit(
    selection: ViewerSelection,
    raw?: string,
    pending?: PendingNavigation,
    request?: SelectedEntry,
  ): void;
  environment: EmbeddedShellEnvironment | undefined;
  interactive: boolean;
  pendingNavigation: RefObject<PendingNavigation | undefined>;
  pendingQuery: RefObject<PendingQuery | undefined>;
  setState: Dispatch<SetStateAction<ShellState>>;
  state: RefObject<ShellState>;
}): void {
  const observed = useRef<ViewerSelection>(undefined);
  const defaults = useRef(environment?.defaults);

  useLayoutEffect(() => {
    if (!environment || !interactive) return;
    const current = state.current.selection;
    const requested = environment.selection;
    const previous = observed.current;
    observed.current = requested;
    const navigation = pendingNavigation.current;
    const acceptedLiveNavigation =
      environment.live &&
      previous !== requested &&
      navigation &&
      sameSelection(navigation.selection, requested)
        ? navigation
        : undefined;
    let selection = requested;
    let request: SelectedEntry | undefined;
    if (environment.live) {
      const lastRequest = state.current.liveSelectionRequest;
      if (
        environment.controlled &&
        (acceptedLiveNavigation ||
          (lastRequest && !sameSelectedEntry(lastRequest, requested)))
      ) {
        request = selectedEntry(requested);
        selection = bindLiveSelection(catalogue, requested);
      } else selection = withSelectedEntry(requested, current);

      const shouldReport =
        previous === undefined
          ? !resumedSelection(requested, environment.retained)
          : request !== undefined && !sameSelectedEntry(current, selection);
      if (
        shouldReport &&
        requested.snapshotId !== undefined &&
        hostRoute(catalogue, selection, undefined, true).view.kind === "missing"
      )
        environment.events().onError?.({
          code: "selection",
          message: "The requested catalogue selection is unavailable.",
        });
    }
    if (!environment.controlled) {
      if (defaults.current === environment.defaults) return;
      defaults.current = environment.defaults;
      pendingNavigation.current = undefined;
      pendingQuery.current = undefined;
      commit(requested);
      return;
    }
    if (sameSelection(current, selection) && request === undefined) {
      const rejected = pendingQuery.current;
      if (rejected && !sameSelection(rejected.selection, current)) {
        pendingNavigation.current = undefined;
        pendingQuery.current = undefined;
        setState((state) => ({ ...state, query: selectionQuery(current) }));
      }
      return;
    }
    const acceptedNavigation = environment.live
      ? acceptedLiveNavigation
      : navigation && sameSelection(navigation.selection, selection)
        ? navigation
        : undefined;
    const query = pendingQuery.current;
    const acceptedRaw =
      query && sameSelection(query.selection, selection)
        ? query.raw
        : undefined;
    pendingNavigation.current = undefined;
    pendingQuery.current = undefined;
    commit(selection, acceptedRaw, acceptedNavigation, request);
  }, [
    catalogue,
    commit,
    environment,
    interactive,
    pendingNavigation,
    pendingQuery,
    setState,
    state,
  ]);
}
