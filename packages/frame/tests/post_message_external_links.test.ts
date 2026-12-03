import assert from "node:assert/strict";
import test from "node:test";

import type { FrameEvent } from "../dist/frame_adapter.js";

import { mounted } from "./post_message_fixture.js";

test("a postMessage mount reports the external links of the page and rejects a link to the frame origin", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const events: FrameEvent[] = [];
  fake.mounted.subscribe((event) => events.push(event));
  assert.equal(
    JSON.parse(fake.posts.at(-1)!.data).events.includes("external-link"),
    true,
  );
  for (const url of [
    "https://example.com/docs?q=1",
    "https://frames.test/other/",
    "javascript:alert(1)",
    "https://example.com/../docs",
  ])
    fake.send({ type: "external-link", url }, fake.sessionNonce);
  assert.deepEqual(events, [
    { type: "external-link", url: "https://example.com/docs?q=1" },
    { type: "error", code: "invalid-message" },
  ]);
});
