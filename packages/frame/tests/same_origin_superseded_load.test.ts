/**
 * A same-origin mount on a reused frame. The frame can still finish an
 * earlier navigation after the mount navigated it, such as the document that
 * the browser restores at Back. That load belongs to no mount: it neither
 * fails the mount nor becomes its document. The mount navigates to its own
 * document once more, and after that the usual rules apply. The decision
 * reads the mount's own navigation, not the frame's `src`, which keeps the
 * frame's first address.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { mountLocalDocument } from "../dist/adapters/same_origin_mount.js";

const origin = "https://app.test";
const documentOf = (screen: string) =>
  `${origin}/static/mokly-generated/${screen}/index.desktop.html`;
const HOME = documentOf("home");
const DETAILS = new URL(documentOf("details"));
const RENDER = `${origin}/mokly-viewer/components/renders/1/static/mokly-generated/home/index.desktop.html`;

const operations = {
  updateUsage: () => undefined,
  list: () => [],
  highlight: () => undefined,
  scroll: () => undefined,
  canvasScroll: () => undefined,
  canvasKeys: () => undefined,
  scrollBy: () => undefined,
  inspect: () => undefined,
  boxModel: () => null,
  contentBox: () => null,
  listLayers: () => ({ layers: [], places: [] }),
  listElements: () => [],
  elementBoxModel: () => null,
  scrollToElement: () => undefined,
  pickElements: () => undefined,
  subscribe: () => undefined,
  dispose: () => undefined,
};

/**
 * A fake same-origin frame whose `src` is `assigned`, with deterministic
 * timers, which records each navigation of its window.
 */
function localFrame(assigned: string) {
  const timers = new Map<number, { callback: () => void; delay: number }>();
  let next = 0;
  const win = Object.assign(new EventTarget(), {
    location: { origin },
    setTimeout(callback: () => void, delay: number) {
      timers.set(++next, { callback, delay });
      return next;
    },
    clearTimeout: (id: number) => timers.delete(id),
    setInterval: () => ++next,
    clearInterval: () => undefined,
  });
  const navigations: string[] = [];
  const attributes = new Map([["src", assigned]]);
  const frame = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: win, baseURI: `${origin}/` },
    contentDocument: null as unknown,
    contentWindow: {
      location: { replace: (address: string) => navigations.push(address) },
    },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    hasAttribute: (name: string) => attributes.has(name),
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  });
  const show = (address: string) => {
    frame.contentDocument = Object.assign(new EventTarget(), {
      URL: address,
      readyState: "complete",
      defaultView: Object.assign(new EventTarget(), { frameElement: frame }),
    });
  };
  show("about:blank");
  return {
    frame: frame as unknown as HTMLIFrameElement,
    navigations,
    limits: () => [...timers.values()].map((timer) => timer.delay),
    load(address: string) {
      show(address);
      frame.dispatchEvent(new Event("load"));
    },
    expire() {
      for (const [id, timer] of [...timers])
        if (timers.delete(id)) timer.callback();
    },
  };
}

/** A frame that showed home through an earlier mount, which ended. */
async function reusedFrame(assigned: string) {
  const fake = localFrame(assigned);
  const controller = new AbortController();
  const first = mountLocalDocument(
    fake.frame,
    new URL(HOME),
    () => operations,
    controller.signal,
  );
  fake.load(HOME);
  await first;
  controller.abort();
  fake.navigations.length = 0;
  return fake;
}

for (const [name, assigned] of [
  ["names the first screen", HOME],
  ["names the mount's document", DETAILS.href],
] as const)
  test(`a load of another document after the mount navigated a reused frame makes it navigate once more, and its own document then mounts, while src ${name}`, async () => {
    const fake = await reusedFrame(assigned);
    let settled = false;
    const mount = mountLocalDocument(fake.frame, DETAILS, () => operations);
    void mount.then(
      () => (settled = true),
      () => (settled = true),
    );
    assert.deepEqual(fake.navigations, [DETAILS.href]);

    fake.load(RENDER);
    await Promise.resolve();
    assert.equal(settled, false);
    assert.deepEqual(fake.navigations, [DETAILS.href, DETAILS.href]);

    fake.load(DETAILS.href);
    const mounted = await mount;
    assert.deepEqual(await mounted.listInstanceBoundaries(), []);
    assert.deepEqual(fake.limits(), []);
  });

test("the mount navigates once more at most, and a second load of another document then ends it as before", async () => {
  const fake = await reusedFrame(HOME);
  const mount = mountLocalDocument(fake.frame, DETAILS, () => operations);
  fake.load(RENDER);
  fake.load(HOME);
  assert.deepEqual(fake.navigations, [DETAILS.href, DETAILS.href]);
  assert.deepEqual(fake.limits(), [5000]);
  fake.expire();
  await assert.rejects(mount, { code: "timeout" });
});

test("a first mount that did not navigate does not navigate at a redirect, and ends after five seconds as before", async () => {
  const fake = localFrame(DETAILS.href);
  const mount = mountLocalDocument(fake.frame, DETAILS, () => operations);
  fake.load(`${origin}/login/index.html`);
  assert.deepEqual(fake.navigations, []);
  assert.deepEqual(fake.limits(), [5000]);
  fake.expire();
  await assert.rejects(mount, { code: "timeout" });
});

test("a document of another origin still ends the mount at once", async () => {
  const fake = await reusedFrame(HOME);
  const mount = mountLocalDocument(fake.frame, DETAILS, () => operations);
  Object.defineProperty(fake.frame, "contentDocument", {
    value: null,
    configurable: true,
  });
  fake.frame.dispatchEvent(new Event("load"));
  await assert.rejects(mount, { code: "origin" });
  assert.deepEqual(fake.navigations, [DETAILS.href]);
});
