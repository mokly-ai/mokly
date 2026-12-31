import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { TestContext } from "node:test";
import vm from "node:vm";

import { Window as BrowserWindow } from "happy-dom";

import { withMembers } from "../../../tests/helpers/document_members.js";
import {
  encodeMessage,
  WIRE_VERSION,
  type WireVersion,
  type MessageBody,
} from "../dist/probe/schema.js";

import { followOwnMethods } from "./own_methods.js";

const bundle = readFileSync(
  new URL("../dist/browser/frame-probe.js", import.meta.url),
  "utf8",
);
const host = "https://app.test";
const nonce = "1".repeat(32);

export function probeDocument(t: TestContext, path = "/page") {
  const dom = new BrowserWindow({
    url: `https://frames.test${path}?mokly-host=${encodeURIComponent(host)}`,
  });
  t.after(() => dom.happyDOM.close());
  const win = dom as unknown as Window & typeof globalThis;
  const doc = win.document;
  followOwnMethods(win);
  doc.head.innerHTML = `<template data-mokly-frame-probe>{"ranges":[],"links":[]}</template>
    <style>* { visibility: visible; opacity: 1; }</style>`;
  doc.body.style.display = "contents";
  withMembers(doc, { fonts: new win.EventTarget() });
  return { doc, win };
}

export function probeWire(
  t: TestContext,
  win: Window & typeof globalThis,
  version: WireVersion = WIRE_VERSION,
  options?: { loadModule?: boolean; onReport?(body: unknown): void },
) {
  const reports: { origin: string; data: unknown }[] = [];
  const parent = {
    postMessage(data: string, origin: string) {
      const body: unknown = JSON.parse(data);
      reports.push({ origin, data: body });
      options?.onReport?.(body);
    },
  };
  Object.defineProperty(win, "parent", { value: parent });
  let tick: FrameRequestCallback | undefined;
  let time = 0;
  win.requestAnimationFrame = (callback) => {
    tick = callback;
    return 1;
  };
  win.cancelAnimationFrame = () => {
    tick = undefined;
  };
  // The longest JSON text that the probe writes, in UTF-8 bytes.
  let longest = 0;
  const context = vm.createContext({
    window: win,
    document: win.document,
    URL,
    TextEncoder,
    HTMLAnchorElement: win.HTMLAnchorElement,
    HTMLAreaElement: win.HTMLAreaElement,
    SVGAElement: win.SVGAElement,
    written: (text: unknown) => {
      if (typeof text === "string")
        longest = Math.max(longest, Buffer.byteLength(text));
    },
  });
  vm.runInContext(
    "{ const write = JSON.stringify; JSON.stringify = (...values) => { const text = write(...values); written(text); return text; }; }",
    context,
  );
  vm.runInContext(
    bundle,
    context,
    options?.loadModule
      ? {
          importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
        }
      : undefined,
  );
  const send = (body: MessageBody, wireVersion = version) =>
    win.dispatchEvent(
      Object.assign(new win.Event("message"), {
        data: encodeMessage(nonce, body, wireVersion),
        origin: host,
        source: parent,
        ports: [],
      }),
    );
  const report = (body: MessageBody) => ({
    origin: host,
    data: {
      channel: "mokly-frame-probe",
      version,
      nonce,
      ...body,
    },
  });
  const assertReply = (request: MessageBody, reply: MessageBody) => {
    reports.length = 0;
    send(request);
    assert.deepEqual(reports, [report(reply)], request.type);
  };
  assertReply({ type: "hello" }, { type: "ready" });
  t.after(() => {
    send({ type: "dispose" });
  });
  return {
    assertReply,
    /** The longest JSON text that the probe wrote so far, in UTF-8 bytes. */
    longestText: () => longest,
    reports,
    report,
    send,
    flush() {
      const next = tick;
      tick = undefined;
      next?.((time += 17));
    },
  };
}
