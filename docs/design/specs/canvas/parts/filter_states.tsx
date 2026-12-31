import type { ReactNode } from "react";

import { DesignInstances } from "../../library/composition.js";
import type { ArtboardViewport } from "../../parts/artboards.js";

import type { FrameScheme } from "./frames.js";

/** The viewports and the schemes that a Frames filter shows. */
export interface ShownFrames {
  viewports: readonly ArtboardViewport[];
  schemes: readonly FrameScheme[];
}

const VIEWPORTS = [["mobile"], ["desktop"], ["desktop", "mobile"]] as const;
const SCHEMES = [["light"], ["dark"], ["light", "dark"]] as const;

/** Every state of the filter: each axis keeps at least one toggle on. */
const STATES: readonly ShownFrames[] = VIEWPORTS.flatMap((viewports) =>
  SCHEMES.map((schemes) => ({ schemes, viewports })),
);

/** The names of a state's toggles that are on, such as `mobile light`. */
function toggles({ schemes, viewports }: ShownFrames): string {
  return [...viewports, ...schemes].join(" ");
}

/**
 * What depends on the Frames filter, drawn once for each state of the filter.
 * An artboard runs no script, so the Canvas stylesheet shows the drawing that
 * matches the filter's checked toggles. Without a filter in the artboard,
 * only the `chosen` state is drawn. Each other state names its instances
 * apart from the chosen one's.
 */
export function FilterStates({
  children,
  chosen,
  filtered,
  inline = false,
}: {
  children: (shown: ShownFrames) => ReactNode;
  /** The state that the artboard opens in. */
  chosen: ShownFrames;
  /** Whether the artboard draws the Frames filter. */
  filtered: boolean;
  /** Whether the drawings stand in a line of text, such as a count. */
  inline?: boolean;
}) {
  const own = toggles(chosen);
  const Drawing = inline ? "span" : "div";
  return STATES.filter((state) => filtered || toggles(state) === own).map(
    (state) => {
      const name = toggles(state);
      return (
        <Drawing className="cv-shows" data-cv-shows={name} key={name}>
          {name === own ? (
            children(state)
          ) : (
            <DesignInstances name={name.replaceAll(" ", "-")}>
              {children(state)}
            </DesignInstances>
          )}
        </Drawing>
      );
    },
  );
}
