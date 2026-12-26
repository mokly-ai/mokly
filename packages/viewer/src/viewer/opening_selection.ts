/** The selection that the host's props ask of the source on the stage. */

import { useMemo, useState } from "react";

import { shellCatalogueModel } from "../catalogue/shell_model.js";
import type { ViewerSelection } from "../host/types.js";
import {
  defaultSelection,
  normalizeSelection,
  readSelection,
  UnavailableSelectionError,
} from "../shell/selection.js";

import type { ViewerSource } from "./shown_source.js";

/** The host's selection for the shown source. */
export interface OpeningSelection {
  /** The complete selection, or undefined when the first source lacks it. */
  normalized: ViewerSelection | undefined;
  /** The defaults of the shown source, the same object while they stay equal. */
  defaults: Partial<ViewerSelection> | undefined;
}

/**
 * Hold the defaults that came with the shown source. A change of the defaults
 * alone waits, because they open a source and never move a reader inside one.
 */
function useSourceDefaults(
  source: ViewerSource,
  defaults: Partial<ViewerSelection> | undefined,
): Partial<ViewerSelection> | undefined {
  const [held, setHeld] = useState({ source, defaults });
  if (held.source === source) return held.defaults;
  setHeld({ source, defaults });
  return defaults;
}

/** Validate the host's selection against the index of the shown source. */
export function useOpeningSelection(
  source: ViewerSource,
  selection: ViewerSelection | undefined,
  hostDefaults: Partial<ViewerSelection> | undefined,
): OpeningSelection {
  const defaults = useSourceDefaults(source, hostDefaults);
  const { loaded, live, resume } = source;
  const model = useMemo(
    () => shellCatalogueModel(loaded.index, new Map()),
    [loaded.index],
  );
  // A later source keeps the shell, whose route then shows what it lacks.
  const [first] = useState(source);
  const later = source !== first;
  const normalized = useMemo(() => {
    const requested = selection ??
      resume?.selection ?? { ...defaultSelection, ...defaults };
    try {
      if (live) return readSelection(requested);
      try {
        return normalizeSelection(model, requested);
      } catch (error) {
        if (later && error instanceof UnavailableSelectionError)
          return readSelection(requested);
        throw error;
      }
    } catch (error) {
      // Other errors come from the catalogue, so the catcher shows its failure.
      if (error instanceof UnavailableSelectionError) return undefined;
      throw error;
    }
  }, [model, live, later, resume, selection, defaults]);
  return { normalized, defaults };
}
