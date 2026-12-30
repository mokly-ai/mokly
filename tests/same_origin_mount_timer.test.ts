import assert from "node:assert/strict";
import test from "node:test";

import { sameOriginAdapter } from "../packages/frame/dist/adapters/same_origin_adapter.js";
import { mountLocalDocument } from "../packages/frame/dist/adapters/same_origin_mount.js";

import { documentDouble } from "./helpers/document_members.js";
import { pageEvent } from "./helpers/fake_frame.js";

const origin = "https://app.test";
const url = new URL("/static/mokly-generated/home/index.mobile.html", origin);

/** A fake same-origin frame with deterministic timers and no real loads. */
function localFrame(assigned?: string) {
  const timers = new Map<number, { callback: () => void; delay: number }>();
  const intervals = new Map<number, { callback: () => void; delay: number }>();
  const replacements: string[] = [];
  const attributes = new Map<string, string>(
    assigned === undefined ? [] : [["src", assigned]],
  );
  let next = 0;
  const win = Object.assign(new EventTarget(), {
    location: { origin },
    setTimeout(callback: () => void, delay: number) {
      timers.set(++next, { callback, delay });
      return next;
    },
    clearTimeout(id: number) {
      timers.delete(id);
    },
    setInterval(callback: () => void, delay: number) {
      intervals.set(++next, { callback, delay });
      return next;
    },
    clearInterval(id: number) {
      intervals.delete(id);
    },
  });
  const frame = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: win, baseURI: `${origin}/` },
    contentDocument: null as unknown,
    contentWindow: {
      location: { replace: (to: string) => void replacements.push(to) },
    },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    hasAttribute: (name: string) => attributes.has(name),
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  });
  const show = (address: string) => {
    frame.contentDocument = documentDouble({
      URL: address,
      readyState: "complete",
      defaultView: { frameElement: frame },
    });
  };
  show("about:blank");
  return {
    frame: frame as unknown as HTMLIFrameElement,
    replacements,
    /** The browser keeps the host page and shows it again. */
    leaveAndReturn() {
      win.dispatchEvent(pageEvent("pagehide", true));
      win.dispatchEvent(pageEvent("pageshow", true));
    },
    limits: () => [...timers.values()].map((timer) => timer.delay),
    polls: () => [...intervals.values()].map((interval) => interval.delay),
    /** Run each poll that is active at that moment, `count` times. */
    poll(count: number) {
      for (let run = 0; run < count; run++)
        for (const interval of [...intervals.values()]) interval.callback();
    },
    load(address: string) {
      show(address);
      frame.dispatchEvent(new Event("load"));
    },
    expire() {
      for (const [id, timer] of [...timers]) {
        if (timers.delete(id)) timer.callback();
      }
    },
  };
}

test("a same-origin mount sets no time limit while its document loads", async () => {
  const fake = localFrame();
  const controller = new AbortController();
  const mount = sameOriginAdapter().mount(fake.frame, {
    url,
    usage: { status: "unavailable" },
    signal: controller.signal,
  });
  assert.deepEqual(fake.limits(), []);
  controller.abort();
  await assert.rejects(mount, { code: "disposed" });
});

test("a load without an accepted document rejects with timeout after five seconds", async () => {
  const fake = localFrame(url.href);
  const mount = sameOriginAdapter().mount(fake.frame, {
    url,
    usage: { status: "unavailable" },
  });
  assert.deepEqual(fake.limits(), []);
  fake.load(`${origin}/static/mokly-generated/other/index.mobile.html`);
  assert.deepEqual(fake.limits(), [5000]);
  fake.expire();
  await assert.rejects(mount, { code: "timeout" });
});

/** The operations of a document whose calls all succeed. */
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

test("loads restart the limit until acceptance, then an unaccepted load ends the mount without a limit", async () => {
  const fake = localFrame(url.href);
  const mount = mountLocalDocument(fake.frame, url, () => operations);
  const other = `${origin}/static/mokly-generated/other/index.mobile.html`;
  fake.load(other);
  assert.deepEqual(fake.limits(), [5000]);
  fake.load(other);
  assert.deepEqual(fake.limits(), [5000]);
  fake.load(url.href);
  assert.deepEqual(fake.limits(), []);
  const mounted = await mount;
  fake.load(other);
  assert.deepEqual(fake.limits(), []);
  fake.expire();
  await assert.rejects(mounted.listInstanceBoundaries(), { code: "disposed" });
  fake.load(url.href);
  assert.deepEqual(fake.limits(), []);
  await assert.rejects(mounted.listInstanceBoundaries(), { code: "disposed" });
});

test("the document check slows down during a long load and stops at disposal", async () => {
  const fake = localFrame(url.href);
  const controller = new AbortController();
  const mount = sameOriginAdapter().mount(fake.frame, {
    url,
    usage: { status: "unavailable" },
    signal: controller.signal,
  });
  assert.deepEqual(fake.polls(), [0]);
  fake.poll(60_000);
  assert.deepEqual(fake.polls(), [100]);
  controller.abort();
  await assert.rejects(mount, { code: "disposed" });
  assert.deepEqual(fake.polls(), []);
});

test("a mount navigates again after a kept host page returns, until its document is accepted", async () => {
  const fake = localFrame(url.href);
  const mount = mountLocalDocument(fake.frame, url, () => operations);
  const before = fake.replacements.length;
  fake.load(`${origin}/static/mokly-generated/other/index.mobile.html`);
  assert.deepEqual(fake.limits(), [5000]);
  fake.leaveAndReturn();
  assert.deepEqual(fake.replacements.slice(before), [url.href]);
  assert.deepEqual(fake.limits(), []);
  fake.load(url.href);
  const mounted = await mount;
  fake.leaveAndReturn();
  assert.equal(fake.replacements.length, before + 1);
  assert.deepEqual(await mounted.listInstanceBoundaries(), []);
});
