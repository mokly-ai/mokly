import assert from "node:assert/strict";
import { test } from "node:test";

import type { ClientEvent } from "../../api/types";
import { noPlace } from "../../presence/place";

import { frame, place, presenceFixture, tab } from "./fixture";

const shown = {
  screenPath: "specs/home",
  viewport: "desktop",
  colorScheme: "light",
} as const;

function pointer(x: number) {
  return { frame: shown, x, y: 10, dx: 0, dy: 0 };
}

function kinds(events: readonly ClientEvent[], type: string) {
  return events.filter((event) => event.type === type);
}

/** The most sends of one kind in any second, by the times they went. */
function busiestSecond(times: readonly number[]): number {
  return Math.max(
    0,
    ...times.map(
      (start) => times.filter((at) => at >= start && at < start + 1000).length,
    ),
  );
}

test("an opening socket sends the reader's place, view and selection, and the pointer only at its next move", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.presence.stageViewChange({
    view: { zoom: 0.5, frame: shown, x: 1, y: 2 },
    reader: true,
  });
  const key = "0123456789abcdef".repeat(4);
  live.presence.stageSelectionChange({ frame: shown, key });
  live.presence.stagePointer(pointer(5));
  live.clock.tick();
  assert.deepEqual(live.sent, []);

  live.open();
  live.clock.tick();
  assert.deepEqual(live.sent, [
    { type: "location", location: place("specs/home") },
    { type: "view", view: { zoom: 0.5, frame: frame(), x: 1, y: 2 } },
    { type: "selection", selection: { frame: frame(), key } },
  ]);

  live.presence.stagePointer(pointer(7));
  live.clock.tick();
  assert.deepEqual(live.sent.slice(3), [
    { type: "cursor", cursor: { frame: frame(), x: 7, y: 10, dx: 0, dy: 0 } },
  ]);
});

test("at most one pointer and one view go for each animation frame, the newest, and at most 30 of each in a second", () => {
  const live = presenceFixture();
  live.at();
  live.open();
  live.clock.tick(100);
  const start = live.sent.length;

  live.presence.stagePointer(pointer(1));
  live.presence.stagePointer(pointer(2));
  live.presence.stagePointer(pointer(3));
  live.clock.tick();
  assert.deepEqual(kinds(live.sent.slice(start), "cursor"), [
    { type: "cursor", cursor: { frame: frame(), x: 3, y: 10, dx: 0, dy: 0 } },
  ]);

  for (let move = 0; move < 120; move += 1) {
    live.presence.stagePointer(pointer(100 + move));
    live.presence.stageViewChange({
      view: { zoom: 1, frame: shown, x: move, y: 0 },
      reader: true,
    });
    live.presence.stagePointer(pointer(500 + move));
    live.clock.tick(10);
  }
  const events = live.sent.slice(start);
  const times = live.sentAt.slice(start);
  for (const type of ["cursor", "view"]) {
    const at = times.filter((_, index) => events[index]?.type === type);
    assert.ok(at.length > 20, type + " keeps moving: " + at.length);
    assert.ok(busiestSecond(at) <= 30, type + ": " + busiestSecond(at));
    assert.equal(new Set(at).size, at.length, type + " goes once a frame");
  }
  live.clock.tick(100);
  assert.deepEqual(kinds(live.sent, "cursor").at(-1), {
    type: "cursor",
    cursor: { frame: frame(), x: 619, y: 10, dx: 0, dy: 0 },
  });
});

test("a hidden tab sends a null pointer once, and none while its pointer is off the stage", () => {
  const live = presenceFixture();
  live.at();
  live.open();
  live.presence.stagePointer(pointer(1));
  live.clock.tick(100);
  live.hide();
  live.clock.tick(100);
  live.hide();
  live.clock.tick(100);
  assert.deepEqual(kinds(live.sent, "cursor"), [
    { type: "cursor", cursor: { frame: frame(), x: 1, y: 10, dx: 0, dy: 0 } },
    { type: "cursor", cursor: null },
  ]);
});

test("a tab that hides right after a pointer move sends its null pointer without a frame, also when the timer wakes early and the viewer goes meanwhile", () => {
  for (const goes of [false, true]) {
    const live = presenceFixture();
    live.at();
    live.open();
    live.presence.stagePointer(pointer(1));
    live.clock.tick(100);
    live.clock.wholeWaits = true;
    live.clock.painting = false;
    live.clock.tick(10);
    live.hide();
    if (goes) live.presence.stagePointer(null);
    live.clock.tick(23);
    assert.equal(kinds(live.sent, "cursor").length, 1, "33 of 33.3 ms passed");
    live.clock.tick(1);
    assert.deepEqual(
      kinds(live.sent, "cursor").slice(1),
      [{ type: "cursor", cursor: null }],
      goes ? "the viewer goes" : "the viewer stays",
    );
  }
});

test("a view that still waits for a frame as the tab hides goes only when the tab shows", () => {
  const live = presenceFixture();
  live.at();
  live.open();
  live.presence.stageViewChange({
    view: { zoom: 2, frame: shown, x: 1, y: 2 },
    reader: false,
  });
  live.clock.tick(10);
  live.clock.painting = false;
  live.hide();
  live.clock.tick(100);
  assert.deepEqual(kinds(live.sent, "view"), [{ type: "view", view: null }]);
  live.clock.painting = true;
  live.show();
  live.clock.tick(16);
  assert.deepEqual(kinds(live.sent, "view").slice(1), [
    { type: "view", view: { zoom: 2, frame: frame(), x: 1, y: 2 } },
  ]);
});

test("a tab that shows again sends its place again, once it knows one and while its socket is open", () => {
  const live = presenceFixture();
  live.open();
  live.hide();
  live.show();
  assert.deepEqual(kinds(live.sent, "location"), []);

  live.at("specs/home");
  live.hide();
  assert.equal(kinds(live.sent, "location").length, 1);
  live.show();
  assert.deepEqual(kinds(live.sent, "location"), [
    { type: "location", location: place("specs/home") },
    { type: "location", location: place("specs/home") },
  ]);

  live.presence.place(noPlace);
  live.hide();
  live.show();
  assert.deepEqual(kinds(live.sent, "location").slice(2), [
    { type: "location", location: null },
    { type: "location", location: null },
  ]);

  live.drop();
  live.hide();
  live.show();
  assert.equal(kinds(live.sent, "location").length, 4);
  live.open();
  assert.deepEqual(kinds(live.sent, "location").slice(4), [
    { type: "location", location: null },
  ]);
});

test("a hidden tab that follows a person keeps the place that Follow opens, and sends it when the tab shows", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(tab("maya-1", "maya", { location: place("specs/home") }));
  live.presence.startFollowing("maya");
  live.hide();
  const start = live.sent.length;
  live.hear({
    type: "location",
    connection: "maya-1",
    location: place("specs/pricing"),
  });
  assert.deepEqual(live.navigations, [place("specs/pricing")]);
  live.at("specs/pricing");
  live.clock.tick(100);
  assert.deepEqual(kinds(live.sent.slice(start), "location"), []);
  live.show();
  assert.deepEqual(kinds(live.sent.slice(start), "location"), [
    { type: "location", location: place("specs/pricing") },
  ]);
});

test("a socket that opens while the tab is hidden sends the selection, then the place and the view when the tab shows", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.presence.stageViewChange({
    view: { zoom: 0.5, frame: shown, x: 1, y: 2 },
    reader: true,
  });
  live.hide();
  live.open();
  live.clock.tick(100);
  assert.deepEqual(live.sent, [{ type: "selection", selection: null }]);
  live.show();
  live.clock.tick(100);
  assert.deepEqual(live.sent.slice(1), [
    { type: "location", location: place("specs/home") },
    { type: "view", view: { zoom: 0.5, frame: frame(), x: 1, y: 2 } },
  ]);
});

test("after the reader leaves the project's pages, a tab that shows sends no place again until a page of the project shows one", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.open();
  live.presence.idle();
  live.hide();
  live.show();
  assert.deepEqual(kinds(live.sent, "location"), [
    { type: "location", location: place("specs/home") },
  ]);
  live.at("specs/home");
  assert.equal(kinds(live.sent, "location").length, 2);
});

test("the place goes when it changes, the selection at once, and nothing goes again after a resync", () => {
  const live = presenceFixture();
  live.open();
  const start = live.sent.length;
  live.at("specs/home");
  live.at("specs/home");
  live.at("specs/pricing");
  live.presence.stageSelectionChange(null);
  assert.deepEqual(live.sent.slice(start), [
    { type: "location", location: place("specs/home") },
    { type: "location", location: place("specs/pricing") },
    { type: "selection", selection: null },
  ]);
  const before = live.sent.length;
  live.hear({ type: "presence", participants: [] });
  live.clock.tick(100);
  assert.equal(live.sent.length, before);
});

test("a pointer, a view or a selection past the contract's bounds goes as null", () => {
  const live = presenceFixture();
  live.at();
  live.open();
  live.presence.stagePointer(pointer(1));
  live.presence.stageViewChange({
    view: { zoom: 1, frame: shown, x: 0, y: 0 },
    reader: true,
  });
  live.clock.tick(100);
  const long = { ...shown, screenPath: "specs/" + "a".repeat(260) };
  live.presence.stagePointer({ ...pointer(1), frame: long });
  live.presence.stageViewChange({
    view: { zoom: 5, frame: shown, x: 0, y: 0 },
    reader: true,
  });
  live.presence.stageSelectionChange({ frame: shown, key: "not-a-key" });
  live.clock.tick(100);
  assert.deepEqual(kinds(live.sent, "cursor").at(-1), {
    type: "cursor",
    cursor: null,
  });
  assert.deepEqual(kinds(live.sent, "view").at(-1), {
    type: "view",
    view: null,
  });
  assert.deepEqual(kinds(live.sent, "selection").at(-1), {
    type: "selection",
    selection: null,
  });
});
