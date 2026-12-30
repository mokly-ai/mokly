import { webcrypto } from "node:crypto";

import type { FrameMount } from "../../packages/frame/dist/frame_adapter.js";
import {
  encodeMessage,
  type MessageBody,
} from "../../packages/frame/dist/probe/schema.js";

export const instanceKey = "a".repeat(64);
export const frameView: FrameMount = {
  url: new URL(
    "https://frames.test/static/mokly-generated/screen/index.html?revision=2#section",
  ),
  usage: {
    status: "ready",
    instances: [
      {
        key: instanceKey,
        componentId: "action",
        id: "action",
        owner: { kind: "entry" },
        order: 0,
        props: {},
        propsKey: "b".repeat(64),
      },
    ],
    slots: [],
    ranges: [{ id: "r-0", target: { kind: "instance", instanceKey } }],
  },
};

/** A page event that says whether the browser keeps the page in its cache. */
export function pageEvent(
  type: "pagehide" | "pageshow",
  persisted: boolean,
): Event {
  return Object.assign(new Event(type), { persisted });
}

/** Fake immediate window and deterministic timers, without real network or DOM IO. */
export function fakeFrame(hostOrigin = "https://app.test") {
  const events = new EventTarget();
  const timers = new Map<number, () => void>();
  const deadlines = new Map<number, number>();
  const posts: { data: string; origin: string }[] = [];
  const replacements: string[] = [];
  const attributes = new Map<string, string>();
  let timer = 0;
  let now = 0;
  const win = Object.assign(events, {
    location: { origin: hostOrigin },
    crypto: webcrypto,
    setTimeout(callback: () => void, delay = 0) {
      const id = ++timer;
      timers.set(id, callback);
      deadlines.set(id, now + delay);
      return id;
    },
    clearTimeout(id: number) {
      timers.delete(id);
      deadlines.delete(id);
    },
  });
  const child = {
    postMessage(data: string, origin: string) {
      posts.push({ data, origin });
    },
    location: {
      replace(url: string) {
        replacements.push(url);
      },
    },
  };
  const element = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: win },
    contentWindow: child,
    hasAttribute(name: string) {
      return attributes.has(name);
    },
    getAttribute(name: string) {
      return attributes.get(name) ?? null;
    },
    setAttribute(name: string, value: string) {
      attributes.set(name, value);
    },
  });
  const raw = (
    data: unknown,
    origin = "https://frames.test",
    source: unknown = child,
    ports: unknown[] = [],
  ) => {
    events.dispatchEvent(
      Object.assign(new Event("message"), { data, origin, source, ports }),
    );
  };
  return {
    frame: element as unknown as HTMLIFrameElement,
    posts,
    replacements,
    attributes,
    timers,
    nonce: () => (JSON.parse(posts.at(-1)!.data) as { nonce: string }).nonce,
    load: () => element.dispatchEvent(new Event("load")),
    /** The browser hides the host page and keeps it, or drops it. */
    leave: (persisted = true) =>
      win.dispatchEvent(pageEvent("pagehide", persisted)),
    /** The browser shows the kept host page again. */
    back: () => win.dispatchEvent(pageEvent("pageshow", true)),
    raw,
    send(body: MessageBody, nonce: string) {
      raw(encodeMessage(nonce, body));
    },
    expire() {
      for (const [id, callback] of [...timers]) {
        if (timers.delete(id)) {
          deadlines.delete(id);
          callback();
        }
      }
    },
    advance(milliseconds: number) {
      now += milliseconds;
      for (const [id, callback] of [...timers]) {
        if (deadlines.get(id)! <= now && timers.delete(id)) {
          deadlines.delete(id);
          callback();
        }
      }
    },
  };
}
