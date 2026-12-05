import assert from "node:assert/strict";
import test from "node:test";

import { ownFrame } from "../dist/adapters/frame_mount.js";
import { watchSameOriginRemount } from "../dist/internal.js";

test("remount recovery requires an unowned readable document of the assigned resource", () => {
  const url = new URL("https://app.test/static/screen.html?revision=2#start");
  const frame = new EventTarget() as HTMLIFrameElement;
  const controller = new AbortController();
  const show = (address: string | undefined) => {
    Object.defineProperty(frame, "contentDocument", {
      value: address ? { URL: address } : null,
      configurable: true,
    });
  };
  show("https://app.test/static/screen?revision=2#returned");
  const release = ownFrame(frame, () => undefined);
  let remounts = 0;
  watchSameOriginRemount(frame, url, controller.signal, () => remounts++);
  const load = () => frame.dispatchEvent(new Event("load"));
  load();
  assert.equal(remounts, 0, "owned resource");
  release();
  load();
  assert.equal(remounts, 1, "unowned resource");
  show("https://app.test/static/other.html?revision=2");
  load();
  assert.equal(remounts, 1, "native destination");
  show(undefined);
  load();
  assert.equal(remounts, 1, "inaccessible document");
  Object.defineProperty(frame, "contentDocument", {
    get() {
      throw new DOMException("Cross-origin document", "SecurityError");
    },
    configurable: true,
  });
  load();
  assert.equal(remounts, 1, "document read failed");
  controller.abort();
});

test("a custom mount without a built-in owner gets no recovery watch", () => {
  const url = new URL("https://app.test/static/screen.html");
  const frame = Object.assign(new EventTarget(), {
    contentDocument: { URL: url.href },
  }) as HTMLIFrameElement;
  const controller = new AbortController();
  let remounts = 0;
  watchSameOriginRemount(frame, url, controller.signal, () => remounts++);
  frame.dispatchEvent(new Event("load"));
  assert.equal(remounts, 0);
  controller.abort();
});
