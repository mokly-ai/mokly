import assert from "node:assert/strict";
import { test } from "node:test";

import { RENDERS_PATH } from "@mokly/model";

import { fakeFrame, frameView } from "../../../tests/helpers/fake_frame.js";
import { postMessageAdapter } from "../src/index.js";
import { FrameError, temporaryPostMessageAdapter } from "../src/internal.js";

const frameOrigin = "https://frames.test";
const preview = `/${RENDERS_PATH}/edited/static/mokly-generated/screen/index.html`;

test("a confined cross-origin render preview mounts after its probe replies", async (t) => {
  const fake = fakeFrame();
  const controller = new AbortController();
  t.after(() => controller.abort());
  const mounting = temporaryPostMessageAdapter({ frameOrigin }).mount(
    fake.frame,
    {
      ...frameView,
      signal: controller.signal,
      url: new URL(`${preview}#section`, frameOrigin),
    },
  );
  void mounting.catch(() => undefined);
  assert.deepEqual(fake.replacements, [
    `${frameOrigin}${preview}?mokly-host=https%3A%2F%2Fapp.test#section`,
  ]);
  assert.equal(
    fake.attributes.get("sandbox"),
    "allow-same-origin allow-scripts",
  );
  let ready = false;
  void mounting.then(
    () => (ready = true),
    () => undefined,
  );
  fake.load();
  await Promise.resolve();
  assert.equal(ready, false);
  assert.equal(fake.posts[0]?.origin, frameOrigin);
  fake.send({ type: "ready" }, fake.nonce());
  await mounting;
  assert.equal(ready, true);
});

test("the private adapter rejects other paths and origins and the public adapter rejects render previews", async (t) => {
  const privateAdapter = temporaryPostMessageAdapter({ frameOrigin });
  for (const [adapter, url] of [
    [privateAdapter, frameView.url],
    [privateAdapter, new URL(preview, "https://other.test")],
    [privateAdapter, new URL(`/${RENDERS_PATH}/index.html`, frameOrigin)],
    [
      privateAdapter,
      new URL(`/${RENDERS_PATH}/edited/styles.css`, frameOrigin),
    ],
    [postMessageAdapter({ frameOrigin }), new URL(preview, frameOrigin)],
  ] as const) {
    const fake = fakeFrame();
    const controller = new AbortController();
    t.after(() => controller.abort());
    const mounting = adapter.mount(fake.frame, {
      ...frameView,
      signal: controller.signal,
      url,
    });
    void mounting.catch(() => undefined);
    assert.deepEqual(fake.replacements, [], url.href);
    await assert.rejects(
      mounting,
      (error: unknown) =>
        error instanceof FrameError && error.code === "origin",
      url.href,
    );
  }
});
