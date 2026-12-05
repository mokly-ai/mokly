import { defineScreen } from "@mokly/mokly";

import { artboards, type ArtboardViewport } from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { StageSelection } from "../parts/selection.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { RemoteCursor, RemoteSelection } from "./parts/marks.js";
import { PEOPLE, readersOf } from "./parts/people.js";

const { jordan, maya, noor, priya, sam, tomas } = PEOPLE;

/**
 * Many people, at the zoom that fits Welcome's four frames. Tomás Ruiz
 * points at Desktop · Light; Sam points between the two light frames, 22
 * screen pixels past Desktop · Light's right edge, which keep their size at
 * every zoom; Maya Chen points at the Toolbar on Mobile · Light, which she
 * and the reader both selected, so her outline stands outside the reader's;
 * and Priya Shah points at Mobile · Dark. Maya's and Priya's pointers stand
 * near the right panel, which floats over the canvas's right edge, so their
 * tags stand on the left. Below 60% the frames' tags hide, also the name on
 * Maya's selection, while each pointer keeps its name. The catalogue's
 * Welcome row draws the first two of the four people
 * who have Welcome open and the count of the rest, and the Details row draws
 * Jordan Lee and Noor Haddad, who reads on a phone, which sends no pointer.
 * Each person draws in their own colour, so the drawing shows the four
 * people colours that the first four do not use. A phone opens the
 * catalogue sheet, whose rows draw the same readers.
 */
function Many({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  const toolbar = WELCOME_INSTANCES.toolbar;
  return (
    <CanvasShell
      catalogue={{
        filter: "all",
        activeKey: "welcome",
        readers: {
          welcome: readersOf([maya, sam, tomas, priya]),
          details: readersOf([jordan, noor]),
        },
      }}
      compactZoom={FITS.phone}
      design={CANVAS_PAGES.presenceMany}
      entry={entry}
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.presenceMany}
          initial="selection"
          selected="toolbar"
        />
      }
      sheet="catalogue"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={welcomeFrames()}
        overlays={{
          "desktop-light": (
            <>
              <RemoteCursor at={{ x: 430, y: 250 }} person={tomas} />
              <RemoteCursor
                at={{ x: 1280, y: 330 }}
                offset={{ dx: 22, dy: 0 }}
                person={sam}
              />
            </>
          ),
          [toolbar.frame.id]: (
            <>
              <StageSelection instance={toolbar} />
              <RemoteSelection instance={toolbar} person={maya} />
              <RemoteCursor at={{ x: 190, y: 268 }} flip person={maya} />
            </>
          ),
          "mobile-dark": (
            <RemoteCursor at={{ x: 330, y: 560 }} flip person={priya} />
          ),
        }}
        selected={toolbar.frame.id}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

export const canvasPresenceManyScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Many people at the zoom that fits Welcome's four frames: four pointers, one of them between frames and two with their tags on the left near the right panel, and Maya Chen's selection of the Toolbar outside the reader's own. Below 60% the frames' tags hide, while each pointer keeps its name. Welcome's catalogue row draws two of its four readers and the count of the rest, and the Details row draws its two readers. Each person draws in their own colour. A phone opens the catalogue sheet with the same readers.",
  ...artboards({
    desktop: <Many viewport="desktop" />,
    mobile: <Many viewport="mobile" />,
  }),
  slug: "many",
  title: "Many people",
});
