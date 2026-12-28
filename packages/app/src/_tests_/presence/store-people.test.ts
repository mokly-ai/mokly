import assert from "node:assert/strict";
import { test } from "node:test";

import { personColor } from "../../presence/colors";

import {
  commit,
  frame,
  otherCommit,
  place,
  presenceFixture,
  reader,
  tab,
  view,
} from "./fixture";

function people(live: ReturnType<typeof presenceFixture>) {
  return live.presence
    .bar()
    .people.map(({ id, name, location }) => [id, name, location?.screenPath]);
}

test("the bar shows each other person once, in the order in which they arrived, and nothing of the reader's own tabs", () => {
  const live = presenceFixture();
  live.at();
  live.open(
    tab("maya-1", "maya"),
    tab("own-2", reader),
    tab("sam-1", "sam"),
    tab("maya-2", "maya"),
  );
  assert.deepEqual(
    live.presence.bar().people.map(({ id, color }) => [id, color]),
    [
      ["maya", personColor("maya")],
      ["sam", personColor("sam")],
    ],
  );
});

test("a person's place is their most recently active tab: the last place, view or pointer on the stage heard, else the last tab of the list", () => {
  const live = presenceFixture();
  live.at();
  live.open(
    tab("maya-1", "maya", { location: place("specs/home") }),
    tab("maya-2", "maya", { location: place("specs/pricing") }),
  );
  assert.deepEqual(people(live), [["maya", "Maya Chen", "specs/pricing"]]);

  live.hear({ type: "cursor", connection: "maya-1", cursor: null });
  assert.deepEqual(people(live), [["maya", "Maya Chen", "specs/pricing"]]);

  const pointer = { frame: frame(), x: 1, y: 2, dx: 0, dy: 0 };
  live.hear({ type: "cursor", connection: "maya-1", cursor: pointer });
  assert.deepEqual(people(live), [["maya", "Maya Chen", "specs/home"]]);

  live.hear({
    type: "selection",
    connection: "maya-2",
    selection: { frame: frame() },
  });
  assert.deepEqual(people(live), [["maya", "Maya Chen", "specs/home"]]);

  live.hear({ type: "view", connection: "maya-2", view: view(1) });
  assert.deepEqual(people(live), [["maya", "Maya Chen", "specs/pricing"]]);

  live.hear({
    type: "location",
    connection: "maya-1",
    location: place("specs/account"),
  });
  assert.deepEqual(people(live), [["maya", "Maya Chen", "specs/account"]]);
});

test("the pointer clear of a tab that hid leaves the person at the place of the tab that showed, in either order", () => {
  const pointer = { frame: frame(), x: 1, y: 2, dx: 0, dy: 0 };
  const clear = { type: "cursor", connection: "maya-1", cursor: null } as const;
  const shown = {
    type: "location",
    connection: "maya-2",
    location: place("specs/pricing"),
  } as const;
  for (const order of [
    [shown, clear],
    [clear, shown],
  ]) {
    const live = presenceFixture();
    live.at();
    live.open(
      tab("maya-1", "maya", { location: place("specs/home") }),
      tab("maya-2", "maya", { location: place("specs/pricing") }),
    );
    live.hear({ type: "cursor", connection: "maya-1", cursor: pointer });
    for (const message of order) live.hear(message);
    assert.deepEqual(
      people(live),
      [["maya", "Maya Chen", "specs/pricing"]],
      order.map(({ type }) => type).join(" then "),
    );
  }
});

test("a join adds or replaces its tab in place, a leave removes one, and an unknown tab's event changes nothing", () => {
  const live = presenceFixture();
  live.at();
  live.open(tab("maya-1", "maya"), tab("sam-1", "sam"));
  live.hear({
    type: "join",
    participant: tab("maya-1", "maya", { name: "Maya C." }),
  });
  live.hear({ type: "join", participant: tab("noor-1", "noor") });
  live.hear({ type: "location", connection: "gone", location: place() });
  live.hear({ type: "leave", connection: "gone" });
  assert.deepEqual(people(live), [
    ["maya", "Maya C.", undefined],
    ["sam", "Sam", undefined],
    ["noor", "noor", undefined],
  ]);
  live.hear({ type: "leave", connection: "sam-1" });
  assert.deepEqual(
    people(live).map(([id]) => id),
    ["maya", "noor"],
  );
});

test("pointers, selections and catalogue readers match a commit across references", () => {
  const live = presenceFixture();
  live.at();
  const branch = "other";
  live.open(
    tab("maya-1", "maya", {
      location: place("specs/pricing", commit, { branch }),
      selection: {
        frame: frame("specs/pricing", commit, branch),
        key: "a".repeat(64),
      },
    }),
    tab("sam-1", "sam", {
      location: place("specs/home", otherCommit),
      selection: { frame: frame("specs/home", otherCommit) },
    }),
    tab("own-2", reader, {
      location: place("specs/home"),
      selection: { frame: frame() },
    }),
  );
  const pointer = {
    frame: frame("specs/home", commit, branch),
    x: 4,
    y: 5,
    dx: 6,
    dy: 7,
  };
  live.hear({ type: "cursor", connection: "maya-1", cursor: pointer });
  live.hear({
    type: "cursor",
    connection: "sam-1",
    cursor: { ...pointer, frame: frame("specs/home", otherCommit) },
  });
  live.hear({ type: "cursor", connection: "own-2", cursor: pointer });

  const maya = {
    id: "maya",
    name: "Maya Chen",
    kind: "person",
    color: personColor("maya"),
  };
  const shown = {
    screenPath: "specs/home",
    viewport: "desktop",
    colorScheme: "light",
  };
  const canvas = live.presence.canvas();
  assert.deepEqual(canvas.cursors, [
    { id: "maya-1", person: maya, pointer: { ...pointer, frame: shown } },
  ]);
  assert.deepEqual(canvas.selections, [
    {
      id: "maya-1",
      person: maya,
      selection: {
        frame: { ...shown, screenPath: "specs/pricing" },
        key: "a".repeat(64),
      },
    },
  ]);
  assert.deepEqual(canvas.readers, [
    { person: maya, screenPath: "specs/pricing" },
  ]);
});

test("without a commit, presence draws on the same branch only", () => {
  const live = presenceFixture();
  live.at("specs/home", null);
  const pointer = {
    frame: frame("specs/home", null),
    x: 1,
    y: 2,
    dx: 0,
    dy: 0,
  };
  const peers = [
    { id: "maya", where: place("specs/home", null) },
    { id: "sam", where: place("specs/home", null, { branch: "other" }) },
    { id: "noor", where: place("specs/home", commit) },
  ];
  live.open(
    ...peers.map(({ id, where }) =>
      tab(id, id, {
        location: where,
        selection: { frame: frame("specs/home", where.commit, where.branch) },
      }),
    ),
  );
  for (const { id, where } of peers) {
    const frame = {
      ...pointer.frame,
      branch: where.branch,
      commit: where.commit,
    };
    live.hear({
      type: "cursor",
      connection: id,
      cursor: { ...pointer, frame },
    });
  }
  const canvas = live.presence.canvas();
  assert.deepEqual(
    canvas.cursors.map(({ id }) => id),
    ["maya"],
  );
  assert.deepEqual(
    canvas.selections.map(({ id }) => id),
    ["maya"],
  );
  assert.deepEqual(
    canvas.readers.map(({ person }) => person.id),
    ["maya"],
  );
});

test("a new list drops every pointer until its next move, and a pointer that leaves the stage goes", () => {
  const live = presenceFixture();
  live.at();
  live.open(tab("maya-1", "maya"));
  const pointer = { frame: frame(), x: 1, y: 2, dx: 0, dy: 0 };
  live.hear({ type: "cursor", connection: "maya-1", cursor: pointer });
  assert.equal(live.presence.canvas().cursors.length, 1);
  live.hear({ type: "cursor", connection: "maya-1", cursor: null });
  assert.equal(live.presence.canvas().cursors.length, 0);
  live.hear({ type: "cursor", connection: "maya-1", cursor: pointer });
  live.hear({ type: "presence", participants: [tab("maya-1", "maya")] });
  assert.deepEqual(live.presence.canvas().cursors, []);
});

test("a pointer that moves keeps the selections and the readers that the canvas drew", () => {
  const live = presenceFixture();
  live.at();
  live.open(tab("maya-1", "maya", { location: place("specs/pricing") }));
  const before = live.presence.canvas();
  live.hear({
    type: "cursor",
    connection: "maya-1",
    cursor: { frame: frame(), x: 1, y: 2, dx: 0, dy: 0 },
  });
  const after = live.presence.canvas();
  assert.notEqual(after.cursors, before.cursors);
  assert.equal(after.selections, before.selections);
  assert.equal(after.readers, before.readers);
});
