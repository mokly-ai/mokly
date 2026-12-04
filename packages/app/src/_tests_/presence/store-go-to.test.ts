import assert from "node:assert/strict";
import { test } from "node:test";

import type { StageView } from "@mokly/viewer";

import type { PresenceLocation } from "../../api/types";

import { place, presenceFixture, tab } from "./fixture";

const elsewhere = "publication-b";

/** The reader's own zoom and pan, at a point of the Home screen's Desktop frame. */
const own: StageView = {
  zoom: 2.5,
  frame: {
    screenPath: "specs/home",
    viewport: "desktop",
    colorScheme: "light",
  },
  x: 40,
  y: 300,
};

/**
 * The reader on the Home screen, after they zoomed and panned it, and Maya at
 * a place of her own.
 */
function readerAtHome(theirs: PresenceLocation) {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.presence.stageViewChange({ view: own, reader: true });
  live.open(tab("maya-1", "maya", { location: theirs }));
  return live;
}

type Live = ReturnType<typeof readerAtHome>;

/** The old viewer ends its reports, and the page shows the person's place. */
function arrive(live: Live, theirs: PresenceLocation) {
  live.presence.stageViewChange({ view: null, reader: false });
  live.presence.place({ publication: theirs.publication, location: theirs });
}

test("Go to keeps the reader's own zoom and pan once the stage shows a section at a place that shows the reader's frame", () => {
  const theirs = place("specs/home", elsewhere);
  const live = readerAtHome(theirs);
  live.presence.goTo("maya");
  assert.deepEqual(live.navigations, [theirs]);
  arrive(live, theirs);
  assert.deepEqual(live.views, []);
  live.shows(0.5);
  assert.deepEqual(live.views, [own]);
  live.shows(0.4);
  assert.deepEqual(live.views, [own]);
});

test("Go to opens fitted at another screen or viewport, and after a move or a navigation of the reader's own", () => {
  const cases: [string, PresenceLocation, (live: Live) => void][] = [
    ["another screen", place("specs/pricing", elsewhere), () => undefined],
    [
      "another viewport",
      place("specs/home", elsewhere, { viewport: "mobile" }),
      () => undefined,
    ],
    [
      "a move of the reader's own",
      place("specs/home", elsewhere),
      (live) =>
        live.presence.stageViewChange({
          view: { ...own, zoom: 1 },
          reader: true,
        }),
    ],
    [
      "a navigation of the reader's own",
      place("specs/home", elsewhere),
      (live) => live.at("specs/other"),
    ],
  ];
  for (const [name, theirs, move] of cases) {
    const live = readerAtHome(theirs);
    live.presence.goTo("maya");
    move(live);
    arrive(live, theirs);
    live.shows(0.5, theirs.screenPath ?? undefined);
    assert.deepEqual(live.views, [], name);
  }
});
