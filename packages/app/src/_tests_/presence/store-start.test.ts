import assert from "node:assert/strict";
import { test } from "node:test";

import type { StageView } from "@mokly/viewer";

import { otherCommit, place, presenceFixture, tab } from "./fixture";

const third = "c".repeat(40);

/** The reader on the Home screen, following Maya to Pricing at another commit. */
function following() {
  const live = presenceFixture();
  const target = place("specs/pricing", otherCommit);
  live.at("specs/home");
  live.open(tab("maya-1", "maya", { location: target }));
  live.presence.startFollowing("maya");
  return { live, target };
}

test("Follow waits while the page opens its place and the live screens start, goes to each move that the person makes meanwhile, and keeps going when the place that it opened first shows", () => {
  const { live, target } = following();
  live.opens(target);
  assert.equal(live.presence.bar().following?.id, "maya");

  const next = place("specs/team", otherCommit);
  live.hear({ type: "location", connection: "maya-1", location: next });
  assert.deepEqual(live.navigations, [target, next]);
  live.at("specs/pricing", otherCommit);
  assert.equal(live.presence.bar().following?.id, "maya");
  live.opens(next);
  live.at("specs/team", otherCommit);
  assert.equal(live.presence.bar().following?.id, "maya");
  assert.deepEqual(live.navigations, [target, next]);
});

test("Follow stops when the page starts the live screens of another commit or shows no screens", () => {
  const cases: [string, (live: ReturnType<typeof presenceFixture>) => void][] =
    [
      ["another commit", (live) => live.opens(place("specs/pricing", third))],
      ["no screens", (live) => live.presence.place({ kind: "absent" })],
    ];
  for (const [name, move] of cases) {
    const { live } = following();
    move(live);
    assert.equal(live.presence.bar().following, undefined, name);
  }
});

test("Go to keeps the reader's own view while the live screens of its place start, and gives it back as the stage first shows a section there", () => {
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
  const theirs = place("specs/home", otherCommit);
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.presence.stageViewChange({ view: own, reader: true });
  live.open(tab("maya-1", "maya", { location: theirs }));
  live.presence.goTo("maya");
  live.presence.stageViewChange({ view: null, reader: false });
  live.opens(theirs);
  live.at("specs/home", otherCommit);
  assert.deepEqual(live.views, []);
  live.shows(0.5);
  assert.deepEqual(live.views, [own]);
});
