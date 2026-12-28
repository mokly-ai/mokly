import assert from "node:assert/strict";
import { test } from "node:test";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../dist/adapters/post_message_adapter.js";
import { loadsFirstPage } from "../dist/internal.js";

test("a cross-origin frame loads its first page from its first mount to its first load", async () => {
  const adapter = postMessageAdapter({ frameOrigin: "https://frames.test" });
  const fake = fakeFrame();
  assert.equal(loadsFirstPage(fake.frame), false, "no mount");

  const first = adapter.mount(fake.frame, frameView);
  assert.equal(loadsFirstPage(fake.frame), true, "the first mount");
  const second = adapter.mount(fake.frame, {
    ...frameView,
    url: new URL("https://frames.test/static/mokly-generated/b/index.html"),
  });
  await assert.rejects(first, { code: "disposed" });
  assert.equal(loadsFirstPage(fake.frame), true, "a second mount");
  fake.load();
  assert.equal(loadsFirstPage(fake.frame), false, "the first load");
  fake.send({ type: "ready" }, fake.nonce());
  await second;

  const later = adapter.mount(fake.frame, frameView);
  assert.equal(loadsFirstPage(fake.frame), false, "a later page");
  fake.load();
  fake.send({ type: "ready" }, fake.nonce());
  (await later).dispose();
});
