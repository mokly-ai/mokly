import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";

import { accessWorkerPath } from "../src/access/paths.js";

export const host = "https://app.test";
export const origin = "https://frames.test";
export const html = await fs.readFile(
  new URL("../dist/browser/access-start.html", import.meta.url),
  "utf8",
);

export function startPage({
  query = `?mokly-host=${encodeURIComponent(host)}`,
  status = 401,
  controlled = false,
  scriptURL = origin + accessWorkerPath,
  registrationFails = false,
  handOffFails = false,
  unregister: unregisterController = async () => true,
} = {}) {
  const requests: { href: string; init: RequestInit }[] = [];
  const registrations: { path: string; init: RegistrationOptions }[] = [];
  const handOff: string[] = [];
  const reports: { data: string; origin: string }[] = [];
  const steps: string[] = [];
  const document = { readyState: "loading" };
  let waitingForLoad: () => void;
  let registered: () => void;
  let unregistering: () => void;
  let reported: () => void;
  let posted: () => void;
  const loadListener = new Promise<void>((resolve) => {
    waitingForLoad = resolve;
  });
  const registration = new Promise<void>((resolve) => {
    registered = resolve;
  });
  const unregistration = new Promise<void>((resolve) => {
    unregistering = resolve;
  });
  const outcome = new Promise<void>((resolve) => {
    reported = resolve;
  });
  const postedToken = new Promise<void>((resolve) => {
    posted = resolve;
  });
  const parent = {
    postMessage(data: string, origin: string) {
      reports.push({ data, origin });
      if (reports.length > 1) reported();
      steps.push(JSON.parse(data).type);
    },
  };
  const worker = Object.assign(new EventTarget(), {
    scriptURL,
    state: "installing",
    postMessage(message: string) {
      if (handOffFails) throw new Error("Worker stopped");
      handOff.push(message);
      posted();
    },
  });
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: controlled ? worker : null,
    async getRegistrations() {
      return [
        {
          active: { scriptURL: `${origin}/other.js` },
          async unregister(): Promise<boolean> {
            steps.push("unregister other worker");
            return true;
          },
        },
        {
          active: worker,
          unregister(): Promise<boolean> {
            steps.push("unregister access worker");
            unregistering();
            return unregisterController();
          },
        },
      ];
    },
    async register(path: string, init: RegistrationOptions) {
      registrations.push({ path, init: structuredClone(init) });
      registered();
      if (registrationFails) throw new Error("Registration refused");
      return { installing: worker, active: null, waiting: null };
    },
  });
  const location = Object.assign(
    new URL(`${origin}/static/screen.html${query}`),
    {
      reload() {
        steps.push("location.reload");
      },
    },
  );
  const events = new EventTarget();
  const window = {
    location,
    parent,
    navigator: { serviceWorker },
    addEventListener(
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions,
    ) {
      events.addEventListener(type, listener, options);
      if (type === "load") waitingForLoad();
    },
    removeEventListener: events.removeEventListener.bind(events),
  };
  const inline = /<script>([\s\S]+)<\/script>/u.exec(html)?.[1];
  assert.ok(inline);
  vm.runInNewContext(inline, {
    window,
    document,
    URL,
    TextEncoder,
    async fetch(href: string, init: RequestInit) {
      requests.push({ href, init: structuredClone(init) });
      return new Response(null, { status });
    },
  });
  return {
    requests,
    reports,
    steps,
    registration,
    unregistration,
    registrations,
    handOff,
    loadListener,
    outcome,
    postedToken,
    href: location.href,
    send(
      data: unknown,
      origin = host,
      source: unknown = parent,
      ports: unknown[] = [],
    ) {
      events.dispatchEvent(
        Object.assign(new Event("message"), { data, origin, source, ports }),
      );
    },
    state(state: string) {
      worker.state = state;
      worker.dispatchEvent(new Event("statechange"));
    },
    ack(data: string, fromWorker = true) {
      serviceWorker.dispatchEvent(
        Object.assign(new Event("message"), {
          data,
          source: fromWorker ? worker : {},
          ports: [],
        }),
      );
    },
    load() {
      document.readyState = "complete";
      events.dispatchEvent(new Event("load"));
    },
  };
}
