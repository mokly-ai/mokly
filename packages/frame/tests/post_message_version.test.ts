import assert from "node:assert/strict";
import test from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameEvent } from "../dist/frame_adapter.js";
import { encodeMessage } from "../dist/probe/schema.js";

/** A message of the version 3 probe that Mokly 0.21.0 embeds in its pages. */
const earlier = (nonce: string, type: string) =>
  JSON.stringify({ channel: "mokly-frame-probe", version: 3, nonce, type });

function mount(canvas = false) {
  const fake = fakeFrame();
  const promise = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(
    fake.frame,
    canvas
      ? { ...frameView, canvasInput: true, canvasScroll: true }
      : frameView,
  );
  fake.load();
  return { fake, promise, nonce: fake.nonce() };
}

test("a page whose probe answers only the version 3 handshake rejects the mount as outdated", async () => {
  const { fake, promise, nonce } = mount();
  assert.deepEqual(
    fake.posts.map(({ data, origin }) => [JSON.parse(data), origin]),
    [
      [
        { channel: "mokly-frame-probe", version: 6, nonce, type: "hello" },
        "https://frames.test",
      ],
      [
        { channel: "mokly-frame-probe", version: 5, nonce, type: "hello" },
        "https://frames.test",
      ],
      [
        { channel: "mokly-frame-probe", version: 4, nonce, type: "hello" },
        "https://frames.test",
      ],
      [
        { channel: "mokly-frame-probe", version: 3, nonce, type: "hello" },
        "https://frames.test",
      ],
      [
        { channel: "mokly-frame-probe", version: 3, nonce, type: "dispose" },
        "https://frames.test",
      ],
    ],
  );
  fake.raw(earlier(nonce, "ready"));
  await assert.rejects(promise, { code: "version" });
  assert.equal(fake.timers.size, 0);
});

test("a version 3 reply from another origin, for another mount, or of another shape leaves the mount waiting", async () => {
  const { fake, promise, nonce } = mount();
  const ready = JSON.parse(earlier(nonce, "ready")) as Record<string, unknown>;
  fake.raw(earlier(nonce, "ready"), "https://other.test");
  fake.raw(earlier("0".repeat(32), "ready"));
  fake.raw(earlier(nonce, "geometry"));
  fake.raw(JSON.stringify({ ...ready, extra: 1 }));
  fake.raw(JSON.stringify({ ...ready, channel: "mokly-inspector" }));
  fake.send({ type: "ready" }, nonce);
  const mounted = await promise;
  fake.raw(earlier(nonce, "ready"));
  const cleared = mounted.highlight([], "off");
  const { requestId } = JSON.parse(fake.posts.at(-1)!.data) as {
    requestId: number;
  };
  fake.send({ type: "ack", requestId }, nonce);
  await cleared;
  mounted.dispose();
});

test("a page whose probe answers the version 4 handshake runs a version 4 session that keeps the page's scroll", async (t) => {
  const { fake, promise, nonce } = mount(true);
  fake.raw(encodeMessage(nonce, { type: "ready" }, 4));
  const mounted = await promise;
  t.after(mounted.dispose);
  const events: FrameEvent[] = [];
  mounted.subscribe((event) => events.push(event));
  const request = JSON.parse(fake.posts.at(-1)!.data) as {
    version: number;
    events: string[];
  };
  assert.equal(request.version, 4);
  assert.deepEqual(request.events, [
    "hover",
    "click",
    "navigation",
    "pick-end",
    "geometry",
    "canvas-wheel",
    "canvas-pinch",
    "canvas-key",
    "canvas-focus",
    "canvas-blur",
  ]);
  fake.raw(encodeMessage(nonce, { type: "ack", requestId: 1 }, 4));
  const scrolling = mounted.canvasScroll!(true);
  assert.equal(
    (
      JSON.parse(fake.posts.at(-1)!.data) as { events: string[] }
    ).events.includes("canvas-scroll"),
    false,
  );
  fake.raw(encodeMessage(nonce, { type: "ack", requestId: 2 }, 4));
  await scrolling;
  fake.raw(encodeMessage(nonce, { type: "canvas-blur" }, 4));
  fake.raw(encodeMessage(nonce, { type: "canvas-blur" }));
  assert.deepEqual(events, [{ type: "canvas-blur" }]);
});

test("a page whose probe answers the version 5 handshake runs a version 5 session that keeps the page's external links", async (t) => {
  const { fake, promise, nonce } = mount(true);
  fake.raw(encodeMessage(nonce, { type: "ready" }, 5));
  const mounted = await promise;
  t.after(mounted.dispose);
  const events: FrameEvent[] = [];
  mounted.subscribe((event) => events.push(event));
  const request = JSON.parse(fake.posts.at(-1)!.data) as {
    version: number;
    events: string[];
  };
  assert.equal(request.version, 5);
  assert.deepEqual(request.events, [
    "hover",
    "click",
    "navigation",
    "pick-end",
    "geometry",
    "canvas-wheel",
    "canvas-pinch",
    "canvas-key",
    "canvas-focus",
    "canvas-blur",
    "canvas-scroll",
    "canvas-press",
  ]);
  const link = { type: "external-link", url: "https://example.com/" } as const;
  fake.raw(encodeMessage(nonce, link, 5));
  fake.raw(encodeMessage(nonce, { type: "canvas-press" }, 5));
  assert.deepEqual(events, [{ type: "canvas-press" }]);
});
