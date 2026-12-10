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
  sameSelectedEntry,
  sameSelection,
  selectionQuery,
} from "./selection.js";
import type { EmbeddedShellEnvironment } from "./store_host.js";
import {
  hostRoute,
  withHostSnapshot,
  type PendingNavigation,
} from "./store_host_routes.js";
import type { ShellState } from "./store_state.js";

export interface PendingQuery {
  raw: string;
  selection: ViewerSelection;
}

/** Install controlled props and judge each new live selection against the shell's index. */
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
  ): void;
  environment: EmbeddedShellEnvironment | undefined;
  interactive: boolean;
  pendingNavigation: RefObject<PendingNavigation | undefined>;
  pendingQuery: RefObject<PendingQuery | undefined>;
  setState: Dispatch<SetStateAction<ShellState>>;
  state: RefObject<ShellState>;
}): void {
  const judged = useRef<{
    requested: ViewerSelection;
    snapshot: string | undefined;
  }>(undefined);

  useLayoutEffect(() => {
    if (!environment || !interactive) return;
    const current = state.current.selection;
    const requested = environment.selection;
    let selection = requested;
    if (environment.live) {
      const previous = judged.current;
      if (!previous || !sameSelectedEntry(previous.requested, requested)) {
        const route = hostRoute(catalogue, requested, undefined, true);
        judged.current = { requested, snapshot: route.snapshot };
        const retained =
          previous === undefined ? environment.retainedSelection : undefined;
        if (
          requested.snapshotId !== undefined &&
          route.view.kind === "missing" &&
          (!retained || !sameSelectedEntry(retained, requested))
        )
          environment.events().onError?.({
            code: "selection",
            message: "The requested catalogue selection is unavailable.",
          });
      }
      const snapshot =
        judged.current?.snapshot ??
        (previous === judged.current &&
        current.screenPath === requested.screenPath
          ? current.snapshotId
          : undefined);
      selection = withHostSnapshot(requested, snapshot);
    }
    if (!environment.controlled) return;
    if (sameSelection(current, selection)) {
      const rejected = pendingQuery.current;
      if (rejected && !sameSelection(rejected.selection, current)) {
        pendingNavigation.current = undefined;
        pendingQuery.current = undefined;
        setState((state) => ({ ...state, query: selectionQuery(current) }));
      }
      return;
    }
    const navigation = pendingNavigation.current;
    const acceptedNavigation =
      navigation && sameSelection(navigation.selection, selection)
        ? navigation
        : undefined;
    const query = pendingQuery.current;
    const acceptedRaw =
      query && sameSelection(query.selection, selection)
        ? query.raw
        : undefined;
    pendingNavigation.current = undefined;
    pendingQuery.current = undefined;
    commit(selection, acceptedRaw, acceptedNavigation);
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
