import assert from "node:assert/strict";
import test from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import type { FrameEvent } from "../dist/frame_adapter.js";

import {
  accessClock,
  accessFrame,
  frameOrigin,
  now,
  pageTransition,
} from "./access_adapter_fixture.js";

/** A message of the version 3 probe that Mokly 0.21.0 embeds in its pages. */
const earlier = (nonce: string, type: string) =>
  JSON.stringify({ channel: "mokly-frame-probe", version: 3, nonce, type });

function mount() {
  const fake = fakeFrame();
  const promise = postMessageAdapter({
    frameOrigin: "https://frames.test",
  }).mount(fake.frame, frameView);
  fake.load();
  return { fake, promise, nonce: fake.nonce() };
}

test("a page whose probe answers only the version 3 handshake rejects the mount as outdated", async () => {
  const { fake, promise, nonce } = mount();
  assert.deepEqual(
    fake.posts.map(({ data, origin }) => [JSON.parse(data), origin]),
    [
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

test("a version 3 ready after an access reload rejects with version and reports no access failure", async (context) => {
  const clock = accessClock(context);
  const onAccessFailure = context.mock.fn();
  const frame = accessFrame(
    postMessageAdapter({
      frameOrigin,
      access: async () => ({ token: "initial", expiresAt: now + 120_000 }),
      onAccessFailure,
    }),
  );
  const rejected = assert.rejects(frame.mount, { code: "version" });
  await frame.start();
  frame.access("reload");
  frame.load();
  frame.raw(earlier(frame.nonce(), "ready"));
  await rejected;
  clock.tick(10_000);
  assert.equal(onAccessFailure.mock.callCount(), 0);
  frame.assertListenersRemoved();
});

test("a version 3 ready during restore disposes version 4 and rejects pending work without an error event", async (context) => {
  const clock = accessClock(context);
  const frame = accessFrame(postMessageAdapter({ frameOrigin }));
  frame.load();
  const nonce = frame.nonce();
  const handshake = frame.posts.slice();
  const mounted = await frame.ready();
  context.after(mounted.dispose);
  const events: FrameEvent[] = [];
  mounted.subscribe((event) => events.push(event));
  const pending = assert.rejects(mounted.listInstanceBoundaries(), {
    code: "version",
  });
  const beforeRestore = frame.posts.length;
  frame.window.dispatchEvent(pageTransition("pagehide"));
  frame.window.dispatchEvent(pageTransition("pageshow"));
  assert.deepEqual(frame.posts.slice(beforeRestore), handshake);
  frame.raw(earlier(nonce, "ready"));
  assert.deepEqual(frame.posts.at(-1), {
    origin: frameOrigin,
    data: JSON.stringify({
      channel: "mokly-frame-probe",
      version: 4,
      nonce,
      type: "dispose",
    }),
  });
  await pending;
  await assert.rejects(mounted.listInstanceBoundaries(), { code: "disposed" });
  clock.tick(5_000);
  assert.deepEqual(events, []);
  frame.assertListenersRemoved();
});
