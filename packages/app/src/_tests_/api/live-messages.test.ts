import assert from "node:assert/strict";
import { test } from "node:test";

import { readLiveMessage } from "../../api/live-messages";

const connection = "2f0d6a43-0a36-4a52-9a1b-5a0d2b4b9f10";
const user = "8a5d2c1e-3b4f-4c6d-8e7f-9a0b1c2d3e4f";
const branch = "feature/checkout";
const commit = "5c9e1f2a7b3d4e8fa1b2c3d4e5f6a7b801234567";
const frame = {
  branch,
  commit,
  screenPath: "specs/home",
  viewport: "mobile",
  colorScheme: "dark",
  stepIndex: 2,
};
/** A message as the socket's text frame carries it. */
function read(message: unknown) {
  return readLiveMessage(JSON.stringify(message));
}

const location = {
  branch,
  commit,
  pullRequest: 12,
  screenPath: null,
  viewport: "both",
  colorScheme: "light",
};

test("a list keeps each readable participant with the contract's fields, and a kept value that breaks the contract counts as null", () => {
  const participant = {
    connection,
    user,
    kind: "person",
    name: "Maya Chen",
    location,
    view: { zoom: 0.5, frame, x: -3, y: 4.5, extra: true },
    selection: { frame: { ...frame, viewport: "tablet" } },
    email: "maya@example.com",
  };
  assert.deepEqual(
    read({
      type: "presence",
      participants: [
        participant,
        { ...participant, connection: 7 },
        { ...participant, kind: "robot" },
      ],
    }),
    {
      type: "presence",
      participants: [
        {
          connection,
          user,
          kind: "person",
          name: "Maya Chen",
          location,
          view: { zoom: 0.5, frame, x: -3, y: 4.5 },
          selection: null,
        },
      ],
    },
  );
});

test("a join, a leave and each event of another socket keep their connection and the contract's fields", () => {
  const joined = {
    connection,
    user,
    kind: "agent",
    name: "",
    location: null,
    view: null,
    selection: null,
  };
  assert.deepEqual(read({ type: "join", participant: joined }), {
    type: "join",
    participant: joined,
  });
  assert.deepEqual(read({ type: "leave", connection }), {
    type: "leave",
    connection,
  });
  const cursor = { frame, x: 1, y: 2, dx: -40, dy: 0 };
  const key = "f".repeat(64);
  for (const [type, value] of [
    ["location", location],
    ["location", { ...location, commit: null }],
    ["cursor", cursor],
    [
      "view",
      { zoom: 2, frame: { ...frame, commit: "fa".repeat(32) }, x: 0, y: 0 },
    ],
    ["selection", { frame, key }],
    ["selection", { frame: { ...frame, commit: null } }],
    ["cursor", null],
  ] as const)
    assert.deepEqual(
      read({ type, connection, [type]: value, sent: 1 }),
      { type, connection, [type]: value },
      type,
    );
});

test("a notice passes, and a frame of another type, a non-object and an event whose value breaks the contract are ignored", () => {
  const notice = { type: "notice", kind: "build", id: connection, sequence: 1 };
  assert.deepEqual(read(notice), notice);
  assert.equal(readLiveMessage("{"), undefined);
  assert.equal(readLiveMessage(new ArrayBuffer(2)), undefined);
  for (const message of [
    null,
    "presence",
    { ...notice, sequence: 1.5 },
    { type: "presence", participants: {} },
    { type: "leave" },
    {
      type: "cursor",
      connection,
      cursor: { frame, x: "1", y: 2, dx: 0, dy: 0 },
    },
    { type: "view", connection, view: { zoom: Number.NaN, frame, x: 0, y: 0 } },
    { type: "location", connection, location: { ...location, pullRequest: 0 } },
    {
      type: "location",
      connection,
      location: { ...location, commit: undefined },
    },
    {
      type: "location",
      connection,
      location: { ...location, commit: commit.toUpperCase() },
    },
    {
      type: "selection",
      connection,
      selection: { frame: { ...frame, commit: undefined } },
    },
    {
      type: "selection",
      connection,
      selection: { frame: { ...frame, branch: undefined } },
    },
    { type: "selection", connection },
    { type: "typing", connection },
  ])
    assert.equal(read(message), undefined, JSON.stringify(message));
});
