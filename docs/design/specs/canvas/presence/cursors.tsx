import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { shownFrames } from "../parts/inspect_layers.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../parts/instance_records.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { RemoteCursor, RemoteSelection } from "./parts/marks.js";
import { PEOPLE, readersOf } from "./parts/people.js";

const { maya } = PEOPLE;

/**
 * Where Maya Chen's pointer stands: over Mobile · Light, beside the View
 * details Action that she selected, or between frames, beside Desktop ·
 * Light, the frame nearest to it, to which the host anchors it: a point of
 * its right edge and an offset of 22 screen pixels, so the pointer stands
 * 22px from that frame at every zoom.
 */
const POINTERS = {
  over: {
    frame: "mobile-light",
    at: { x: 104, y: 150 },
    offset: { dx: 0, dy: 0 },
  },
  between: {
    frame: "desktop-light",
    at: { x: 1280, y: 300 },
    offset: { dx: 22, dy: 0 },
  },
} as const;

/**
 * Two people: Maya Chen has Welcome open beside the reader. The canvas is at
 * 100%, panned onto Mobile · Light, so the tags show: her pointer with her
 * name, and her selection of the View details Action in her colour with her
 * name. Her avatar stands at the end of Welcome's catalogue row. On a phone,
 * the one frame is the reader's own Mobile frame in the artboard's scheme,
 * and a mark shows only on the frame that it names: the light artboard shows
 * Maya's marks on Mobile · Light, and the dark artboard's Mobile · Dark
 * shows none.
 */
function Cursors({
  pointer,
  viewport,
}: {
  pointer: keyof typeof POINTERS;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  const details = WELCOME_INSTANCES.details;
  const { at, frame, offset } = POINTERS[pointer];
  const selection = <RemoteSelection instance={details} person={maya} />;
  const cursor = <RemoteCursor at={at} offset={offset} person={maya} />;
  const overlays =
    frame === details.frame.id
      ? {
          [frame]: (
            <>
              {selection}
              {cursor}
            </>
          ),
        }
      : { [details.frame.id]: selection, [frame]: cursor };
  const design =
    pointer === "over" ? CANVAS_PAGES.presence : CANVAS_PAGES.presenceBetween;
  const frames = welcomeFrames();
  return (
    <CanvasShell
      catalogue={{
        filter: "all",
        activeKey: "welcome",
        readers: { welcome: readersOf([maya]) },
      }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      people={[maya]}
      tab="inspect"
      panel={
        <WelcomeInspect
          design={design}
          frames={shownFrames(frames, viewport)}
        />
      }
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        overlays={overlays}
        pan="end"
        view={WELCOME_VIEW}
        zoom={100}
      />
    </CanvasShell>
  );
}

export const canvasPresenceScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "Two people: Maya Chen has Welcome open beside the reader. Her pointer and her selection of the View details Action stand on Mobile · Light in her colour, each with her name, and her avatar stands at the end of Welcome's catalogue row. On a phone, her marks show on the light artboard's Mobile · Light; the dark artboard's Mobile · Dark shows none, because each mark names its frame.",
  ...artboardStates(
    {
      state: "over",
      title: "Over a frame",
      desktop: <Cursors pointer="over" viewport="desktop" />,
      mobile: <Cursors pointer="over" viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "Maya Chen's pointer between Desktop · Light and Mobile · Light: the host anchors it to the nearer frame, Desktop · Light, at a point of its right edge and an offset of 22 screen pixels, so it stands as far from that frame at every zoom. On a phone, the one frame does not hold her pointer.",
        desktop: <Cursors pointer="between" viewport="desktop" />,
        mobile: <Cursors pointer="between" viewport="mobile" />,
        slug: "between",
        title: "Between frames",
      },
    ],
  ),
  slug: "cursors",
  title: "Cursors",
});
