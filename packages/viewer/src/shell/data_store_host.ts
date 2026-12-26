/** How a shell's data controllers reach the shell that owns them. */

import type { Dispatch, SetStateAction } from "react";

import type { CatalogueReadModel } from "@mokly/model";

import type { HeldDetailFile } from "../catalogue/held_details.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";

import type { Catalogue } from "./catalogue.js";
import type { ComparisonMode } from "./comparison_presentation.js";
import {
  shellStateWithCatalogue,
  type ShellDataSnapshot,
} from "./data_commit.js";
import type { ShellDataController } from "./data_controller.js";
import type { ShellDataHost } from "./data_controller_host.js";
import type { ShellDataSource } from "./data_source.js";
import {
  liveRouteLocation,
  selectedEntry,
  type LiveViewerResume,
} from "./live_selection.js";
import type { ShellState } from "./store_state.js";

interface Current<T> {
  current: T;
}

/** What one shell root gives its data store. */
export interface ShellDataStoreInput {
  initial: ShellDataSnapshot;
  /** The index of `source`, which a new source installs. */
  index: CatalogueReadModel;
  details?: readonly HeldDetailFile[] | undefined;
  /** The shell state once a new source installs its catalogue. */
  sourceState(state: ShellState, catalogue: Catalogue): ShellState;
  interactive: boolean;
  comparisonMode: Current<ComparisonMode>;
  onLiveDeploymentChanged?: ((resume: LiveViewerResume) => void) | undefined;
  onVersionError?: ((error: MoklyVersionError) => void) | undefined;
  setState: Dispatch<SetStateAction<ShellState>>;
  source: ShellDataSource | undefined;
  state: ShellState;
  stateRef: Current<ShellState>;
}

/** The source that a shell shows, and the controller of its data. */
export interface InstalledSource {
  source: ShellDataSource | undefined;
  controller: ShellDataController;
}

/**
 * What one controller asks of the shell. `installed` says whether its source
 * is still the shell's, so an older source changes nothing.
 */
export function controllerHost(
  latest: Current<ShellDataStoreInput>,
  installed: () => boolean,
): ShellDataHost {
  return {
    prepare(next) {
      if (!installed()) return () => undefined;
      const current = latest.current;
      const state = shellStateWithCatalogue(
        current.stateRef.current,
        next.catalogue,
      );
      return () => {
        if (!installed()) return;
        current.stateRef.current = state;
        current.setState(state);
      };
    },
    route: () => latest.current.stateRef.current.route,
    ...(latest.current.onLiveDeploymentChanged
      ? {
          liveDeploymentChanged: () => {
            if (!installed()) return;
            const current = latest.current;
            const state = current.stateRef.current;
            current.onLiveDeploymentChanged?.({
              selection: state.selection,
              request:
                state.liveSelectionRequest ?? selectedEntry(state.selection),
              location: liveRouteLocation(state.route),
              comparison: state.comparisonIntent
                ? (state.resumedComparison ?? "side")
                : current.comparisonMode.current,
            });
          },
        }
      : {}),
    versionError: (error) => {
      if (installed()) latest.current.onVersionError?.(error);
    },
    warn: (message, cause) => console.warn(message, cause),
  };
}
