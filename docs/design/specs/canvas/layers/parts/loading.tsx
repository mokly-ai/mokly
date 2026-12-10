import type { ArtboardViewport } from "../../../parts/artboards.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { shownFrames } from "../../parts/inspect_layers.js";
import { WelcomeInspect } from "../../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../../parts/instance_records.js";
import { ScreenSelection } from "../../parts/selection_stage.js";
import { CanvasShell } from "../../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

import { LAYERS_PAGES as L } from "./destinations.js";

/**
 * Welcome's four frames on Inspect with nothing selected, right after
 * Inspect opens, while each frame's element details load: the Layers tree
 * lists the component rows alone, closed, under a head that says the
 * details load, and the Selection section says so above its hint. The row
 * of View details opens the selection that its instance record names for
 * the time while the details load, and every other row opens its canonical
 * selection. On a phone, the Inspect sheet at its first height lists the
 * page of the frame that the compact form shows.
 */
export function LoadingInspect({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={L.layersLoading}
      entry={entry}
      panel={
        <WelcomeInspect
          design={L.layersLoading}
          elementDetails="loading"
          frames={shownFrames(frames, viewport)}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

/**
 * The View details Action selected on Mobile · Light while the element
 * details load: a component click selects at once, so the canvas draws the
 * selection, and the Layers tree lists the component rows alone with the
 * Action's row marked. The Selection section shows the Action's head, the
 * line that says the details load, and its props, size, box model, and
 * source. On a phone, the Inspect sheet at its first height holds the tree
 * and the selection, below the selected Action and its tags.
 */
export function LoadingSelected({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <ScreenSelection
      catalogue={{ filter: "all", activeKey: "welcome" }}
      design={L.layersLoadingSelected}
      entry={CANVAS_ENTRIES.welcome}
      frames={welcomeFrames()}
      instance={WELCOME_INSTANCES.details}
      panel={
        <WelcomeInspect
          design={L.layersLoadingSelected}
          elementDetails="loading"
          initial="selection"
          selected="details"
        />
      }
      sheet="panel"
      view={WELCOME_VIEW}
      viewport={viewport}
    />
  );
}
