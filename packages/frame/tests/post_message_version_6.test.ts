import assert from "node:assert/strict";
import test from "node:test";

import { instanceKey } from "../../../tests/helpers/fake_frame.js";
import type { FrameEvent } from "../dist/frame_adapter.js";

import {
  boundary,
  listFixture,
  outcome,
} from "./post_message_list_parts_fixture.js";

test("a version 6 page keeps Inspect, external links, and list parts, without element features", async (t) => {
  const fake = await listFixture(t, undefined, 6);
  const { mounted } = fake;
  const envelope = {
    channel: "mokly-frame-probe",
    version: 6,
    nonce: fake.nonce(),
  };
  const methods = [
    "listElements",
    "checkElements",
    "listElementBoundaries",
    "elementBoxModel",
    "scrollToElement",
    "pickElements",
  ].filter((method) => Object.hasOwn(mounted, method));
  const events: FrameEvent[] = [];
  mounted.subscribe((event) => events.push(event));
  const subscription = JSON.parse(fake.posts.at(-1)!.data) as unknown;
  fake.send({ type: "ack", requestId: 1 });
  const inspecting = mounted.inspect!(true);
  const inspect = JSON.parse(fake.posts.at(-1)!.data) as unknown;
  fake.send({ type: "ack", requestId: 2 });
  await inspecting;
  const listed = outcome(mounted.listInstanceBoundaries());
  fake.send({
    type: "boundaries",
    requestId: 3,
    boundaries: [boundary(instanceKey, [])],
    more: true,
  });
  fake.send({ type: "boundaries", requestId: 3, boundaries: [boundary()] });

  const click = { type: "click", key: instanceKey, boxes: [] } as const;
  const hover = { type: "hover", key: instanceKey, boxes: [] } as const;
  for (const body of [
    click,
    hover,
    { ...click, element: 0 },
    { ...hover, element: 0 },
    { ...click, key: null, element: 0 },
    { ...click, key: null },
    { type: "layers" },
  ])
    fake.send(body);
  assert.deepEqual(
    { methods, subscription, inspect, listed: await listed, events },
    {
      methods: [],
      subscription: {
        ...envelope,
        type: "subscribe",
        requestId: 1,
        events: [
          "hover",
          "click",
          "navigation",
          "external-link",
          "pick-end",
          "geometry",
        ],
      },
      inspect: { ...envelope, type: "inspect", requestId: 2, on: true },
      listed: {
        status: "fulfilled",
        value: [{ key: instanceKey, ranges: [{ id: "r-0", boxes: [] }] }],
      },
      events: [click, hover],
    },
  );
});
