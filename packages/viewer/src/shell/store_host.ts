/** Embedded host selection and navigation integration for the shared shell store. */

import { useCallback, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { FrameNavigation } from "@mokly/frame";

import type { ViewerEvents, ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import type { ShellContext } from "./context.js";
import {
  liveRouteLocation,
  selectedEntry,
  type LiveViewerResume,
  type SelectedEntry,
} from "./live_selection.js";
import type { NavSectionNode } from "./nav_tree.js";
import { useShellRoot } from "./root_context.js";
import { routeFromUrl, type ShellRoute } from "./routes.js";
import { sameSelection } from "./selection.js";
import type { ShellBrowserActions } from "./store_browser.js";
import { sameShellRoute } from "./store_browser_routes.js";
import { withFilterSelection } from "./store_filters.js";
import {
  announceNavigation,
  committedHostRoute,
  frameMissState,
  hostClick,
  hostLink,
  proposeHostSelection,
  requestHostLink,
  type PendingNavigation,
  withHostRoute,
} from "./store_host_routes.js";
import { useHostSelection, type PendingQuery } from "./store_host_selection.js";
import { hostTabActions } from "./store_host_tabs.js";
import type { ShellState } from "./store_state.js";

/** Host behavior needed by an application-owned shell root. */
export interface EmbeddedShellEnvironment {
  baseUrl: URL;
  controlled: boolean;
  /** The defaults of the shown source, the same object while they stay equal. */
  defaults?: Partial<ViewerSelection> | undefined;
  events(): ViewerEvents;
  live?: true;
  retained?: LiveViewerResume | undefined;
  onNavigation(): void;
  open(url: string, target: string, features: string): unknown;
  selection: ViewerSelection;
}

export interface ShellHostActions extends ShellBrowserActions {
  select(
    selection: Partial<ViewerSelection>,
    rawQuery?: string,
    readerFrames?: true,
  ): void;
}

interface HostStoreInput {
  catalogue: Catalogue;
  context: ShellContext;
  environment?: EmbeddedShellEnvironment;
  interactive: boolean;
  sections: readonly NavSectionNode[];
  setState: Dispatch<SetStateAction<ShellState>>;
  state: ShellState;
}

/** Bind shell actions to controlled or uncontrolled public viewer props. */
export function useShellHost(input: HostStoreInput): ShellHostActions {
  const elements = useShellRoot()?.elements;
  const stateRef = useRef(input.state);
  const environmentRef = useRef(input.environment);
  const pendingNavigation = useRef<PendingNavigation | undefined>(undefined);
  const pendingQuery = useRef<PendingQuery | undefined>(undefined);
  stateRef.current = input.state;
  environmentRef.current = input.environment;
  const catalogueRef = useRef(input.catalogue);
  catalogueRef.current = input.catalogue;
  const sectionsRef = useRef(input.sections);
  sectionsRef.current = input.sections;

  const commit = useCallback(
    (
      selection: ViewerSelection,
      rawQuery?: string,
      pending?: PendingNavigation,
      request?: SelectedEntry,
    ) => {
      const environment = environmentRef.current;
      if (!environment) return;
      const current = stateRef.current;
      const routeChanged =
        current.selection.screenPath !== selection.screenPath ||
        current.selection.snapshotId !== selection.snapshotId;
      const frameChanged =
        routeChanged ||
        current.selection.viewport !== selection.viewport ||
        current.selection.colorScheme !== selection.colorScheme;
      const route = committedHostRoute(
        input.catalogue,
        current,
        selection,
        pending,
        environment.live === true,
      );
      const displayChanged = !sameShellRoute(current.route, route);
      let next = withFilterSelection(current, selection);
      if (pending?.readerFrames)
        next.viewportFilterRevision = (current.viewportFilterRevision ?? 0) + 1;
      if (environment.live && (request || !environment.controlled))
        next = {
          ...next,
          liveSelectionRequest: request ?? selectedEntry(selection),
        };
      if (displayChanged)
        next = withHostRoute(next, route, input.sections, input.catalogue);
      if (rawQuery !== undefined) next = { ...next, query: rawQuery };
      stateRef.current = next;
      input.setState(next);
      if (frameChanged || displayChanged) environment.onNavigation();
      if (displayChanged) {
        announceNavigation(
          environment,
          input.catalogue,
          selection,
          route.fragment,
          pending,
        );
      }
    },
    [input.catalogue, input.sections, input.setState],
  );

  const select = useCallback(
    (
      partial: Partial<ViewerSelection>,
      rawQuery?: string,
      readerFrames?: true,
    ) => {
      const environment = environmentRef.current;
      if (!environment) return;
      const current = stateRef.current.selection;
      const catalogue = catalogueRef.current;
      const next = proposeHostSelection(
        catalogue,
        sectionsRef.current,
        current,
        partial,
        environment.live,
      );
      if (sameSelection(current, next)) {
        if (
          !environment.controlled &&
          !sameShellRoute(
            stateRef.current.route,
            committedHostRoute(
              catalogue,
              stateRef.current,
              next,
              undefined,
              environment.live === true,
            ),
          )
        ) {
          commit(next, rawQuery);
          return;
        }
        if (rawQuery !== undefined) {
          pendingQuery.current = { raw: rawQuery, selection: next };
          input.setState((state) => ({ ...state, query: rawQuery }));
        }
        return;
      }
      const routeChanged =
        current.screenPath !== next.screenPath ||
        current.snapshotId !== next.snapshotId;
      const navigation =
        routeChanged || readerFrames
          ? { selection: next, ...(readerFrames ? { readerFrames } : {}) }
          : undefined;
      pendingNavigation.current = navigation;
      if (rawQuery !== undefined)
        pendingQuery.current = { raw: rawQuery, selection: next };
      if (!environment.controlled) commit(next, rawQuery, navigation);
      environment.events().onSelectionChange?.(next);
    },
    [commit, input.setState],
  );

  const requestRoute = useCallback(
    (route: ShellRoute, navigation?: FrameNavigation) => {
      const environment = environmentRef.current;
      if (!environment) return;
      const screenPath =
        route.view.kind === "target" ? route.view.target.entry.path : null;
      const catalogue = catalogueRef.current;
      const next = proposeHostSelection(
        catalogue,
        sectionsRef.current,
        stateRef.current.selection,
        {
          screenPath,
          snapshotId: route.snapshot,
          ...(route.viewport ? { viewport: route.viewport } : {}),
          ...(route.colorScheme ? { colorScheme: route.colorScheme } : {}),
        },
      );
      const pending: PendingNavigation = {
        selection: next,
        ...(route.fragment ? { fragment: route.fragment } : {}),
        ...(environment.live ? { location: liveRouteLocation(route) } : {}),
        ...(navigation ? { navigation } : {}),
      };
      pendingNavigation.current = pending;
      if (sameSelection(stateRef.current.selection, next)) {
        commit(next, undefined, pending);
        return;
      }
      if (!environment.controlled) commit(next, undefined, pending);
      environment.events().onSelectionChange?.(next);
    },
    [commit],
  );

  useHostSelection({
    catalogue: input.catalogue,
    commit,
    environment: input.environment,
    interactive: input.interactive,
    pendingNavigation,
    pendingQuery,
    setState: input.setState,
    state: stateRef,
  });

  return {
    navigateFrame(href, navigation) {
      const environment = environmentRef.current;
      if (!environment) return;
      const route = routeFromUrl(
        input.catalogue,
        new URL(href, environment.baseUrl),
      );
      if (route.view.kind === "missing") {
        const current = stateRef.current;
        const next = frameMissState(
          current,
          route,
          input.sections,
          environment.controlled,
          input.catalogue,
        );
        environment.events().onError?.({
          code: "frame",
          message: "The requested catalogue selection is unavailable.",
        });
        if (next === current) return;
        stateRef.current = next;
        input.setState(next);
        environment.onNavigation();
        return;
      }
      requestRoute(route, navigation);
    },
    navigateLink(href) {
      const environment = environmentRef.current;
      if (!environment) return;
      const route = routeFromUrl(
        input.catalogue,
        new URL(href, environment.baseUrl),
      );
      requestHostLink(route, environment, requestRoute);
    },
    linkRoute: (event) =>
      hostLink(event, input.catalogue, environmentRef.current, elements)?.route,
    onShellClick(event) {
      hostClick(
        event,
        input.catalogue,
        environmentRef.current,
        requestRoute,
        elements,
      );
    },
    ...hostTabActions(environmentRef),
    select,
  };
}
