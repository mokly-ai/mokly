import assert from "node:assert/strict";
import test from "node:test";

import { instanceKey } from "../../../tests/helpers/fake_frame.js";
import type { FrameEvent } from "../dist/frame_adapter.js";

import { mounted } from "./post_message_fixture.js";
import { listFixture, outcome } from "./post_message_list_parts_fixture.js";

/** A session id above the most layers of one list, as a long session gives. */
const id = 2_000_000;
const layer = (element: number, parent: number | null = null) =>
  [element, "p", 0, parent, "r-0", null, null, 2166136261] as const;

test("listElements lists the layers by session id and gives each as an object", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const listed = fake.mounted.listElements!();
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data), {
    channel: "mokly-frame-probe",
    version: 10,
    nonce: fake.sessionNonce,
    type: "list-layers",
    requestId: 1,
  });
  fake.send(
    {
      type: "element-layers",
      requestId: 1,
      layers: [
        [id, "section", 0, null, "r-0", "card", "card wide", 1],
        [id + 1, "circle", 1, id, null, null, "dot", 2],
        [id + 2, "mi", 2, id, null, null, null, 3],
        [id + 3, "x-custom", 3, null, null, null, null, 4],
      ],
      places: [],
    },
    fake.sessionNonce,
  );
  assert.deepEqual(await listed, {
    layers: [
      {
        element: id,
        tag: "section",
        namespace: "html",
        parent: null,
        region: "r-0",
        id: "card",
        className: "card wide",
        text: 1,
      },
      {
        element: id + 1,
        tag: "circle",
        namespace: "svg",
        parent: id,
        region: null,
        id: null,
        className: "dot",
        text: 2,
      },
      {
        element: id + 2,
        tag: "mi",
        namespace: "mathml",
        parent: id,
        region: null,
        id: null,
        className: null,
        text: 3,
      },
      {
        element: id + 3,
        tag: "x-custom",
        namespace: "other",
        parent: null,
        region: null,
        id: null,
        className: null,
        text: 4,
      },
    ],
    places: [],
  });
});

test("layer parts join their layers in order and then their places", async (t) => {
  const fake = await listFixture(t, {
    status: "ready",
    instances: [],
    slots: [],
    ranges: [
      { id: "r-0", target: { kind: "root" } },
      {
        id: "r-1",
        target: { kind: "slot", slotKey: "c".repeat(64) },
        parentId: "r-0",
      },
    ],
  });
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  fake.send({ type: "ack", requestId: 1 });
  const result = outcome(fake.mounted.listElements!());
  fake.send({
    type: "element-layers",
    requestId: 2,
    layers: [layer(id)],
    places: [],
    more: true,
  });
  fake.send({ type: "layers" });
  fake.send({
    type: "element-layers",
    requestId: 2,
    layers: [layer(id + 1, id)],
    places: [["r-1", id, 1]],
  });
  const value = await result;
  assert.deepEqual(
    {
      status: value.status,
      layers:
        value.status === "fulfilled"
          ? value.value.layers.map(({ element }) => element)
          : [],
      places: value.status === "fulfilled" ? value.value.places : [],
      events,
    },
    {
      status: "fulfilled",
      layers: [id, id + 1],
      places: [{ region: "r-1", parent: id, position: 1 }],
      events: [{ type: "layers" }],
    },
  );
});

test("a layer part that holds only places joins the list", async (t) => {
  const fake = await listFixture(t, {
    status: "ready",
    instances: [],
    slots: [],
    ranges: [
      { id: "r-0", target: { kind: "root" } },
      {
        id: "r-1",
        target: { kind: "slot", slotKey: "c".repeat(64) },
        parentId: "r-0",
      },
    ],
  });
  const result = outcome(fake.mounted.listElements!());
  fake.send({
    type: "element-layers",
    requestId: 1,
    layers: [layer(id), layer(id + 1, id)],
    places: [],
    more: true,
  });
  fake.send({
    type: "element-layers",
    requestId: 1,
    layers: [],
    places: [["r-1", id, 1]],
  });
  const value = await result;
  assert.deepEqual(
    value.status === "fulfilled"
      ? {
          layers: value.value.layers.map(({ element }) => element),
          places: value.value.places,
        }
      : value,
    {
      layers: [id, id + 1],
      places: [{ region: "r-1", parent: id, position: 1 }],
    },
  );
});

test("a version 7 mount forwards the layers event and session ids in pointer events", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  const bodies = [
    { type: "layers" },
    { type: "hover", key: instanceKey, boxes: [], element: id },
    { type: "click", key: null, boxes: [], element: id },
  ] as const;
  for (const body of bodies) fake.send(body, fake.sessionNonce);
  assert.deepEqual(events, bodies);
});

test("listElements needs ready usage and sends no request without it", async (t) => {
  const fake = await mounted({ status: "unavailable" });
  t.after(fake.mounted.dispose);
  const before = fake.posts.length;
  await assert.rejects(fake.mounted.listElements!(), { code: "unavailable" });
  assert.equal(fake.posts.length, before);
});
