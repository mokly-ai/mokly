import assert from "node:assert/strict";
import { test } from "node:test";

import type { StageView } from "@mokly/viewer";

import { place, presenceFixture, tab, view } from "./fixture";

const elsewhere = "publication-b";

/** How the reader's stage takes a view of a screen: no publication. */
function staged(zoom: number, screenPath = "specs/home"): StageView {
  const frame = {
    screenPath,
    viewport: "desktop",
    colorScheme: "light",
  } as const;
  return { zoom, frame, x: 100, y: 80 };
}

/** The reader follows Maya, who reads the same screen as the reader. */
function followingMaya() {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(tab("maya-1", "maya", { location: place(), view: view(2) }));
  live.presence.startFollowing("maya");
  return live;
}

function following(live: ReturnType<typeof presenceFixture>) {
  return live.presence.bar().following?.id;
}

test("Go to opens the place of the person's most recently active tab once and copies no view", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(
    tab("maya-1", "maya", {
      location: place("specs/pricing", elsewhere),
      view: view(2, "specs/pricing", elsewhere),
    }),
  );
  live.presence.goTo("maya");
  assert.deepEqual(live.navigations, [place("specs/pricing", elsewhere)]);
  live.at("specs/pricing", elsewhere);
  live.shows();
  live.hear({
    type: "location",
    connection: "maya-1",
    location: place("specs/account", elsewhere),
  });
  assert.deepEqual(live.views, []);
  assert.equal(live.navigations.length, 1);
  assert.equal(following(live), undefined);
});

test("Follow goes to the person's place, takes their view once the stage shows it, and keeps in step with each move", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(
    tab("maya-1", "maya", {
      location: place("specs/pricing", elsewhere),
      view: view(2, "specs/pricing", elsewhere),
    }),
  );
  live.presence.startFollowing("maya");
  assert.deepEqual(live.navigations, [place("specs/pricing", elsewhere)]);
  assert.deepEqual(live.views, []);

  live.at("specs/pricing", elsewhere);
  assert.deepEqual(live.views, []);
  live.shows();
  assert.deepEqual(live.views, [staged(2, "specs/pricing")]);

  live.hear({
    type: "view",
    connection: "maya-1",
    view: view(3, "specs/pricing", elsewhere),
  });
  assert.deepEqual(live.views.at(-1), staged(3, "specs/pricing"));
  live.hear({
    type: "location",
    connection: "maya-1",
    location: place("specs/account", elsewhere),
  });
  assert.deepEqual(live.navigations.at(-1), place("specs/account", elsewhere));
  assert.equal(following(live), "maya");
});

test("Follow opens a place once while the reader's page loads it, as the person's view changes", () => {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(tab("maya-1", "maya", { location: place("specs/pricing") }));
  live.presence.startFollowing("maya");
  for (const zoom of [1, 2, 3])
    live.hear({
      type: "view",
      connection: "maya-1",
      view: view(zoom, "specs/pricing"),
    });
  assert.deepEqual(live.navigations, [place("specs/pricing")]);
  live.at("specs/pricing");
  live.shows();
  assert.deepEqual(live.views, [staged(3, "specs/pricing")]);
});

test("Follow stops when the reader moves the view, opens another screen, goes to a person or presses Stop, and nothing moves after", () => {
  type Live = ReturnType<typeof followingMaya>;
  const moves: [string, (live: Live) => void, number][] = [
    [
      "a view that the reader moved",
      (live) => live.presence.stageViewChange({ view: null, reader: true }),
      0,
    ],
    ["another screen", (live) => live.at("specs/other"), 0],
    ["Go to", (live) => live.presence.goTo("maya"), 1],
    ["Stop", (live) => live.presence.stopFollowing(), 0],
  ];
  for (const [name, move, opened] of moves) {
    const live = followingMaya();
    assert.deepEqual(live.views, [staged(2)], name);
    move(live);
    assert.equal(following(live), undefined, name);
    live.hear({ type: "view", connection: "maya-1", view: view(3) });
    live.hear({
      type: "location",
      connection: "maya-1",
      location: place("specs/account"),
    });
    assert.deepEqual(
      [live.views.length, live.navigations.length],
      [1, opened],
      name,
    );
  }
});

test("Follow keeps on through a refit, a search and the stage's own moves", () => {
  const live = followingMaya();
  live.presence.stageViewChange({ view: staged(0.5), reader: false });
  live.at("specs/home");
  live.hear({ type: "view", connection: "maya-1", view: view(3) });
  assert.equal(following(live), "maya");
  assert.deepEqual(live.views.at(-1), staged(3));
});

test("Follow stops when the person's last tab leaves, not before", () => {
  const live = presenceFixture();
  live.at();
  live.shows();
  live.open(
    tab("maya-1", "maya", { location: place() }),
    tab("maya-2", "maya", { location: place() }),
  );
  live.presence.startFollowing("maya");
  live.hear({ type: "leave", connection: "maya-2" });
  assert.equal(following(live), "maya");
  live.hear({ type: "leave", connection: "maya-1" });
  assert.equal(following(live), undefined);
  live.hear({
    type: "join",
    participant: tab("maya-3", "maya", { location: place("specs/pricing") }),
  });
  assert.equal(following(live), undefined);
  assert.deepEqual(live.navigations, []);
});

test("Follow pauses while the socket reconnects, resumes at once when the new list holds the person, and stops when it does not", () => {
  for (const holds of [true, false]) {
    const live = followingMaya();
    live.drop();
    live.failOpen();
    assert.equal(following(live), "maya");
    const moved = tab("maya-1", "maya", {
      location: place("specs/pricing"),
      view: view(3, "specs/pricing"),
    });
    live.open(...(holds ? [moved] : []));
    assert.equal(following(live), holds ? "maya" : undefined);
    if (!holds) live.hear({ type: "join", participant: moved });
    assert.equal(following(live), holds ? "maya" : undefined);
    assert.deepEqual(
      live.navigations,
      holds ? [place("specs/pricing")] : [],
      String(holds),
    );
  }
});

test("a person whose page shows no publication offers no Go to and no Follow", () => {
  const live = presenceFixture();
  live.at();
  live.open(tab("sam-1", "sam"));
  live.presence.goTo("sam");
  live.presence.startFollowing("sam");
  assert.deepEqual(live.navigations, []);
  assert.equal(following(live), undefined);
});
