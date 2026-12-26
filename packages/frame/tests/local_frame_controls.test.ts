import assert from "node:assert/strict";
import test from "node:test";

import { withMembers } from "../../../tests/helpers/document_members.js";
import { localFrameAccess } from "../src/adapters/same_origin_access.js";
import { sameOriginAdapter } from "../src/adapters/same_origin_adapter.js";
import { createMountAuthentication } from "../src/adapters/same_origin_identity.js";
import type { FrameEvent } from "../src/frame_adapter.js";

import { runtimeFixture } from "./probe_runtime_fixture.js";

test("local inspection stays unavailable when the immediate document cannot authenticate", () => {
  const frame = { contentDocument: null } as unknown as HTMLIFrameElement;
  const url = new URL("https://app.test/static/screen.html");
  const authentication = createMountAuthentication(frame, null, url);
  assert.equal(
    authentication.authenticateAssignedDocument(frame.contentDocument, url),
    undefined,
  );
});

test("replacing a local frame preserves the exact query and fragment", () => {
  const replacements: string[] = [];
  const frame = {
    contentWindow: {
      location: { replace: (url: string) => replacements.push(url) },
    },
  } as unknown as HTMLIFrameElement;
  const url = new URL("https://app.test/static/screen.html?revision=2#summary");
  localFrameAccess(frame).replace(url);
  assert.deepEqual(replacements, [url.href]);
});

test("a same-origin canvas mount reports scroll and keeps the current pointer through a usage update", async (t) => {
  const fixture = runtimeFixture(t);
  const { doc, win, flush, environment } = fixture;
  fixture.runtime.__dispose();
  const url = new URL(
    "https://app.test/static/mokly-generated/screen/index.html",
  );
  const host = Object.assign(new EventTarget(), environment, {
    location: url,
    setInterval: () => 1,
    clearInterval() {},
    clearTimeout() {},
  });
  const attributes = new Map([["src", url.href]]);
  const frame = Object.assign(new EventTarget(), {
    contentDocument: doc,
    ownerDocument: { baseURI: url.href, defaultView: host },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    hasAttribute: (name: string) => attributes.has(name),
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  });
  withMembers(doc, { URL: url.href, readyState: "complete" });
  Object.defineProperty(win, "frameElement", { value: frame });
  const events: FrameEvent[] = [];
  const onEvent = (event: FrameEvent) => {
    if (event.type === "canvas-pointer") events.push(event);
  };
  const mounted = await sameOriginAdapter().mount(
    frame as unknown as HTMLIFrameElement,
    {
      url,
      usage: { status: "pending" },
      canvasInput: true,
      onEvent,
    },
  );
  t.after(mounted.dispose);
  const unsubscribe = mounted.subscribe(onEvent);
  doc.documentElement.scrollTop = 90;
  doc.dispatchEvent(
    new win.PointerEvent("pointermove", {
      pointerType: "mouse",
      clientX: 50,
      clientY: 10,
    }),
  );
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: 50, y: 100, scrollX: 0, scrollY: 90 },
  ]);

  await mounted.updateUsage!({ status: "unavailable" });
  doc.documentElement.scrollTop = 110;
  doc.dispatchEvent(new win.Event("scroll"));
  flush();
  assert.deepEqual(events.splice(0), [
    { type: "canvas-pointer", x: 50, y: 120, scrollX: 0, scrollY: 110 },
  ]);

  unsubscribe();
  doc.dispatchEvent(
    new win.PointerEvent("pointermove", {
      pointerType: "mouse",
      clientX: 60,
      clientY: 20,
    }),
  );
  flush();
  assert.deepEqual(events, []);
});
