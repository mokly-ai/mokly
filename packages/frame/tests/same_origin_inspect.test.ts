import assert from "node:assert/strict";
import test from "node:test";

import { Window as BrowserWindow } from "happy-dom";

import { sameOriginAdapter } from "../dist/adapters/same_origin_adapter.js";
import type { FrameEvent } from "../dist/frame_adapter.js";

test("same-origin Inspect applies at once and survives usage and authenticated document changes", async (t) => {
  const host = new BrowserWindow({ url: "https://app.test" });
  const url = new URL(
    "/static/mokly-generated/home/index.mobile.html",
    host.location.href,
  );
  const frame = host.document.createElement("iframe");
  frame.setAttribute("src", url.href);
  const documents = [host];
  t.after(async () => {
    for (const win of documents) await win.happyDOM.close();
  });

  const load = () => {
    const win = new BrowserWindow({ url: url.href });
    documents.push(win);
    const doc = win.document;
    Object.defineProperty(win, "frameElement", { value: frame });
    Object.defineProperty(doc, "readyState", { value: "complete" });
    Object.defineProperty(doc, "fonts", { value: new win.EventTarget() });
    Object.defineProperty(frame, "contentDocument", {
      value: doc,
      configurable: true,
    });
    frame.dispatchEvent(new host.Event("load"));
    return () => {
      const click = new win.MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });
      doc.body.dispatchEvent(click);
      return click.defaultPrevented;
    };
  };
  const first = load();
  const mounted = await sameOriginAdapter().mount(
    frame as unknown as HTMLIFrameElement,
    {
      url,
      usage: { status: "unavailable" },
    },
  );
  t.after(mounted.dispose);
  assert.equal(first(), false, "initial state");
  const enabling = mounted.inspect!(true);
  assert.equal(first(), true, "before the call settles");
  await enabling;

  await mounted.updateUsage!({
    status: "ready",
    instances: [],
    slots: [],
    ranges: [],
  });
  assert.equal(first(), true, "after a usage update");
  const second = load();
  assert.equal(second(), true, "after a document change");
  mounted.dispose();
  assert.equal(second(), false, "after disposal");
  await assert.rejects(mounted.inspect!(true), { code: "disposed" });
});

test("a native load retires Inspect and returning to the assignment does not revive the mount", async (t) => {
  const host = new BrowserWindow({ url: "https://app.test" });
  const url = new URL(
    "/static/mokly-generated/home/index.mobile.html",
    host.location.href,
  );
  const frame = host.document.createElement("iframe");
  frame.setAttribute("src", url.href);
  const documents = [host];
  t.after(async () => {
    for (const win of documents) await win.happyDOM.close();
  });
  const load = (address: string) => {
    const win = new BrowserWindow({ url: address });
    documents.push(win);
    const doc = win.document;
    doc.body.innerHTML = '<input type="checkbox">';
    Object.defineProperty(win, "frameElement", { value: frame });
    Object.defineProperty(doc, "readyState", { value: "complete" });
    Object.defineProperty(doc, "fonts", { value: new win.EventTarget() });
    Object.defineProperty(frame, "contentDocument", {
      value: doc,
      configurable: true,
    });
    frame.dispatchEvent(new host.Event("load"));
    const checkbox = doc.querySelector("input")!;
    return () => {
      const click = new win.MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        button: 0,
      });
      checkbox.dispatchEvent(click);
      return { prevented: click.defaultPrevented, checked: checkbox.checked };
    };
  };
  const first = load(url.href);
  const events: FrameEvent[] = [];
  const mounted = await sameOriginAdapter().mount(
    frame as unknown as HTMLIFrameElement,
    {
      url,
      usage: { status: "unavailable" },
      onEvent: (event) => events.push(event),
    },
  );
  t.after(mounted.dispose);
  await mounted.inspect!(true);
  assert.deepEqual(first(), { prevented: true, checked: false });
  events.length = 0;

  const other = load(new URL("../other/index.mobile.html", url).href);
  assert.equal(frame.getAttribute("src"), url.href);
  await assert.rejects(mounted.inspect!(true), { code: "disposed" });
  assert.deepEqual(other(), { prevented: false, checked: true });
  const returned = load(url.href);
  await assert.rejects(mounted.inspect!(true), { code: "disposed" });
  assert.deepEqual(returned(), { prevented: false, checked: true });
  assert.deepEqual(events, []);
});
