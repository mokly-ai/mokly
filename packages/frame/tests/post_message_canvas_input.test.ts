import assert from "node:assert/strict";
import test from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameEvent } from "../dist/frame_adapter.js";
import { encodeMessage, type MessageBody } from "../dist/probe/schema.js";

import { keyReport } from "./canvas_key_report.js";
import { mounted } from "./post_message_fixture.js";

const defaultEvents = [
  "hover",
  "click",
  "navigation",
  "external-link",
  "pick-end",
  "geometry",
  "layers",
];
const canvasEvents = [
  { type: "canvas-wheel", deltaY: -42, deltaMode: 2, x: 73, y: 38 },
  { type: "canvas-pinch", scale: 1.25, x: 12, y: 41 },
  keyReport("=", { code: "Equal" }),
  { type: "canvas-focus", visible: false },
  { type: "canvas-blur" },
  { type: "canvas-press" },
  { type: "canvas-pointer", x: null, y: null, scrollX: -5, scrollY: 49 },
] as const satisfies readonly MessageBody[];
const canvasNames = canvasEvents.map(({ type }) => type);
/** The keys of the shell, which a document forwards as canvas keys too. */
const shellKeys = [
  keyReport("Escape", { code: "Escape" }),
  keyReport("k", { code: "KeyK", mod: "ctrl" }),
] as const satisfies readonly MessageBody[];

test("a version 7 probe keeps element inspection and omits the pointer subscription", async (t) => {
  const fake = fakeFrame();
  const ready = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, { ...frameView, canvasInput: true });
  fake.load();
  const nonce = fake.nonce();
  const send = (body: MessageBody) => fake.raw(encodeMessage(nonce, body, 7));
  send({ type: "ready" });
  const frame = await ready;
  t.after(frame.dispose);

  const events: FrameEvent[] = [];
  frame.subscribe((event) => events.push(event));
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data), {
    channel: "mokly-frame-probe",
    version: 7,
    nonce,
    type: "subscribe",
    requestId: 1,
    events: [
      ...defaultEvents,
      ...canvasNames.filter((name) => name !== "canvas-pointer"),
    ],
  });
  send({ type: "ack", requestId: 1 });
  send({ type: "layers" });
  send(canvasEvents[6]);
  assert.deepEqual(events, [{ type: "layers" }]);

  assert.equal(typeof frame.listElements, "function");
  const layers = frame.listElements!();
  send({ type: "element-layers", requestId: 2, layers: [], places: [] });
  assert.deepEqual(await layers, { layers: [], places: [] });
});

test("a postMessage mount without canvas opt-in keeps its subscription and ignores canvas messages", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data).events, defaultEvents);
  for (const event of canvasEvents) fake.send(event, fake.sessionNonce);
  assert.deepEqual(events, []);
});

test("a postMessage canvas subscription survives a usage update and empties on unsubscribe", async (t) => {
  const fake = await mounted({ status: "unavailable" }, true);
  t.after(fake.mounted.dispose);
  const unsubscribe = fake.mounted.subscribe(() => {});
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data), {
    channel: "mokly-frame-probe",
    version: 10,
    nonce: fake.sessionNonce,
    type: "subscribe",
    requestId: 1,
    events: ["navigation", "external-link", ...canvasNames],
  });
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  const updating = fake.mounted.updateUsage!(frameView.usage);
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data).events, [
    ...defaultEvents,
    ...canvasNames,
  ]);
  fake.send({ type: "ack", requestId: 2 }, fake.sessionNonce);
  fake.send({ type: "ack", requestId: 3 }, fake.sessionNonce);
  await updating;

  const scrolling = fake.mounted.canvasScroll!(true);
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data).events, [
    ...defaultEvents,
    "canvas-wheel",
    "canvas-pinch",
    "canvas-key",
    "canvas-focus",
    "canvas-blur",
    "canvas-scroll",
    "canvas-press",
    "canvas-pointer",
  ]);
  fake.send({ type: "ack", requestId: 4 }, fake.sessionNonce);
  await scrolling;
  unsubscribe();
  assert.deepEqual(JSON.parse(fake.posts.at(-1)!.data).events, []);
});

test("a listening canvas mount delivers only authenticated events with their exact fields", async (t) => {
  const fake = await mounted({ status: "unavailable" }, true);
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  const sent = [...canvasEvents, ...shellKeys];
  for (const event of sent) {
    const json = encodeMessage(fake.sessionNonce, event);
    const first = fake.sessionNonce[0] === "a" ? "b" : "a";
    fake.raw(json, "https://frames.test", {});
    fake.raw(json, "https://other.test");
    fake.send(event, first + fake.sessionNonce.slice(1));
  }
  assert.deepEqual(events, []);
  for (const event of sent) fake.send(event, fake.sessionNonce);
  assert.deepEqual(events, sent);
});

test("a canvas mount ignores invalid event values without settling pending requests", async (t) => {
  const fake = await mounted({ status: "unavailable" }, true);
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  const result = fake.mounted.contentBox!();
  fake.send({ ...canvasEvents[0], deltaY: 1_000_001 }, fake.sessionNonce);
  fake.raw(
    JSON.stringify({
      ...JSON.parse(encodeMessage(fake.sessionNonce, canvasEvents[3])),
      visible: "true",
    }),
  );
  fake.raw(
    JSON.stringify({
      ...JSON.parse(encodeMessage(fake.sessionNonce, canvasEvents[6])),
      x: 5,
    }),
  );
  assert.deepEqual(events, []);
  fake.send(
    { type: "content-box", requestId: 2, contentBox: null },
    fake.sessionNonce,
  );
  await assert.doesNotReject(async () => assert.equal(await result, null));
});

test("a canvas mount without a listener discards authenticated canvas events", async (t) => {
  const fake = await mounted({ status: "pending" }, true);
  t.after(fake.mounted.dispose);
  const removed: FrameEvent[] = [];
  const unsubscribe = fake.mounted.subscribe((event) => removed.push(event));
  unsubscribe();
  for (const event of canvasEvents) fake.send(event, fake.sessionNonce);
  assert.deepEqual(removed, []);
});
