import assert from "node:assert/strict";
import test from "node:test";

import { documentDouble } from "../../../tests/helpers/document_members.js";
import { ownFrame } from "../dist/adapters/frame_mount.js";
import type { FrameErrorCode } from "../dist/frame_adapter.js";
import { watchSameOriginRemount } from "../dist/internal.js";

test("remount recovery requires an unowned readable document of the assigned resource", () => {
  const url = new URL("https://app.test/static/screen.html?revision=2#start");
  const frame = new EventTarget() as HTMLIFrameElement;
  const controller = new AbortController();
  const show = (address: string | undefined) => {
    Object.defineProperty(frame, "contentDocument", {
      value: address ? documentDouble({ URL: address }) : null,
      configurable: true,
    });
  };
  show("https://app.test/static/screen?revision=2#returned");
  const release = ownFrame(frame, () => undefined);
  let remounts = 0;
  let ends = 0;
  watchSameOriginRemount(
    frame,
    url,
    controller.signal,
    () => ends++,
    () => remounts++,
  );
  const load = () => frame.dispatchEvent(new Event("load"));
  load();
  assert.deepEqual(
    { ends, remounts },
    { ends: 0, remounts: 0 },
    "owned resource",
  );
  release();
  show("https://app.test/static/other.html?revision=2");
  load();
  assert.deepEqual(
    { ends, remounts },
    { ends: 1, remounts: 0 },
    "unowned resource",
  );
  load();
  assert.deepEqual(
    { ends, remounts },
    { ends: 1, remounts: 0 },
    "native destination",
  );
  show(undefined);
  load();
  assert.deepEqual(
    { ends, remounts },
    { ends: 1, remounts: 0 },
    "inaccessible document",
  );
  Object.defineProperty(frame, "contentDocument", {
    get() {
      throw new DOMException("Cross-origin document", "SecurityError");
    },
    configurable: true,
  });
  load();
  assert.deepEqual(
    { ends, remounts },
    { ends: 1, remounts: 0 },
    "document read failed",
  );
  show("https://app.test/static/screen?revision=2#returned");
  load();
  assert.deepEqual({ ends, remounts }, { ends: 1, remounts: 1 }, "return");
  controller.abort();
});

test("a custom mount without a built-in owner gets no recovery watch", () => {
  const url = new URL("https://app.test/static/screen.html");
  const frame = Object.assign(new EventTarget(), {
    contentDocument: documentDouble({ URL: url.href }),
  }) as HTMLIFrameElement;
  const controller = new AbortController();
  let remounts = 0;
  watchSameOriginRemount(
    frame,
    url,
    controller.signal,
    () => {},
    () => remounts++,
  );
  frame.dispatchEvent(new Event("load"));
  assert.equal(remounts, 0);
  controller.abort();
});

test("a watch hears each end of its mount at once, with the code of the end", () => {
  const url = new URL("https://app.test/static/screen.html");
  const frame = new EventTarget() as HTMLIFrameElement;
  const watch = (signal = new AbortController().signal) => {
    const ends: FrameErrorCode[] = [];
    watchSameOriginRemount(
      frame,
      url,
      signal,
      (code) => ends.push(code),
      () => {},
    );
    return ends;
  };
  const release = ownFrame(frame, () => undefined);
  const timedOut = watch();
  release("timeout");
  assert.deepEqual(timedOut, ["timeout"]);
  frame.dispatchEvent(new Event("load"));
  frame.dispatchEvent(new Event("load"));
  assert.deepEqual(timedOut, ["timeout", "disposed"], "the next load");

  // A mount that takes the frame disposes the mount before it.
  const releaseFirst = ownFrame(frame, () => releaseFirst());
  const taken = watch();
  const releaseSecond = ownFrame(frame, () => releaseSecond());
  assert.deepEqual(taken, ["disposed"]);

  const controller = new AbortController();
  const stopped = watch(controller.signal);
  controller.abort();
  releaseSecond();
  assert.deepEqual(stopped, [], "a watch that the shell stopped");
});

test("a watch hears of a mount that ended with the hidden host page only at the next load", () => {
  const url = new URL("https://app.test/static/screen.html");
  const host = new EventTarget();
  const frame = Object.assign(new EventTarget(), {
    contentDocument: null,
    ownerDocument: { defaultView: host },
  }) as unknown as HTMLIFrameElement;
  const release = ownFrame(frame, () => release());
  const ends: FrameErrorCode[] = [];
  watchSameOriginRemount(
    frame,
    url,
    new AbortController().signal,
    (code) => ends.push(code),
    () => {},
  );
  host.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(ends, []);
  frame.dispatchEvent(new Event("load"));
  frame.dispatchEvent(new Event("load"));
  assert.deepEqual(ends, ["disposed"]);
});
