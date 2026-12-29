import vm from "node:vm";

import { documentDouble } from "../../../tests/helpers/document_members.js";

export function probeHarness(bundle: string, query: string, hasMap = true) {
  const declaredHost =
    new URLSearchParams(query).get("mokly-host") ?? "https://app.test";
  const messages: { data: string; origin: string }[] = [];
  const listeners = new Map<string, EventListener>();
  const documentListeners = new Map<string, EventListener>();
  let wheelOptions: AddEventListenerOptions | undefined;
  const frames = new Map<number, FrameRequestCallback>();
  const scrolls: number[] = [];
  let frameId = 0;
  let time = 0;
  let inspected = 0,
    observed = 0,
    removed = 0,
    trapped = 0;
  let parsing: "map" | "body" | undefined;
  const parent = {
    postMessage(data: string, origin: string) {
      messages.push({ data, origin });
    },
  };
  Object.defineProperty(parent, "location", {
    get() {
      trapped++;
      throw new Error("parent.location accessed");
    },
  });
  const doc = documentDouble({
    getRootNode: () => doc,
    currentScript: {
      remove() {
        removed++;
      },
    },
    get body() {
      return parsing && {};
    },
    get readyState() {
      return parsing ? "loading" : "complete";
    },
    querySelectorAll() {
      inspected++;
      if (!hasMap) return [];
      // The browser shows an open template before its text is complete.
      if (parsing === "map")
        return [{ content: { textContent: '{"ranges":[' } }];
      return [
        {
          content: {
            textContent: JSON.stringify({
              ranges: [],
              links: [
                { screenPath: "screen", target: { kind: "top" } },
                { screenPath: "screen", target: { kind: "parent" } },
                {
                  screenPath: "screen",
                  target: { kind: "named", name: "preview" },
                },
              ],
            }),
          },
        },
      ];
    },
    addEventListener(
      type: string,
      listener: EventListener,
      options: AddEventListenerOptions,
    ) {
      documentListeners.set(type, listener);
      options.signal?.addEventListener("abort", () =>
        documentListeners.delete(type),
      );
    },
    removeEventListener(type: string) {
      documentListeners.delete(type);
    },
    fonts: { addEventListener() {} },
    get defaultView() {
      return win;
    },
  });
  class Observer {
    observe() {
      observed++;
    }
    disconnect() {}
  }
  class Link {
    constructor(readonly index: number) {}
    get nodeType() {
      return 1;
    }
    get ownerDocument() {
      return doc;
    }
    closest() {
      return this;
    }
    hasAttribute() {
      return false;
    }
    getAttribute() {
      return String(this.index);
    }
  }
  const win = {
    location: new URL(`https://frames.test/static/screen.html${query}`),
    parent,
    document: doc,
    addEventListener(
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions,
    ) {
      listeners.set(type, listener);
      if (type === "wheel") wheelOptions = options;
      options?.signal?.addEventListener("abort", () => listeners.delete(type));
    },
    removeEventListener(type: string) {
      listeners.delete(type);
    },
    requestAnimationFrame(callback: FrameRequestCallback) {
      frames.set(++frameId, callback);
      return frameId;
    },
    cancelAnimationFrame(handle: number) {
      frames.delete(handle);
    },
    scrollBy({ top }: ScrollToOptions) {
      scrolls.push(top!);
    },
    AbortController,
    ResizeObserver: Observer,
    MutationObserver: Observer,
    Element: Link,
  };
  Object.defineProperty(win, "top", {
    get() {
      trapped++;
      throw new Error("window.top accessed");
    },
  });
  vm.runInNewContext(bundle, {
    window: win,
    document: doc,
    URL,
    TextEncoder,
    AbortController,
    HTMLAnchorElement: Link,
    HTMLAreaElement: Link,
    SVGAElement: Link,
  });
  return {
    messages,
    scrolls,
    listeners,
    documentListeners,
    facts: () => ({ inspected, observed, trapped }),
    removedScripts: () => removed,
    /**
     * Hold the parser inside the map or inside the body, or let it end the
     * document. A page script has opened the body before the map.
     */
    parse(inside: "map" | "body" | undefined) {
      parsing = inside;
    },
    activate(index: number) {
      let prevented = false;
      listeners.get("click")?.({
        type: "click",
        target: new Link(index),
        currentTarget: win,
        button: 0,
        preventDefault() {
          prevented = true;
        },
      } as unknown as Event);
      return prevented;
    },
    wheel(input: WheelEventInit) {
      let prevented = false;
      listeners.get("wheel")?.({
        type: "wheel",
        deltaMode: 0,
        ...input,
        preventDefault() {
          prevented = wheelOptions?.passive === false;
        },
      } as unknown as Event);
      return prevented;
    },
    flush() {
      time += 17;
      const callbacks = [...frames.values()];
      frames.clear();
      for (const callback of callbacks) callback(time);
    },
    // An inert case then stays inert only because the probe refused its host.
    send(data: unknown, origin = declaredHost, source: unknown = parent) {
      listeners.get("message")?.({
        data,
        origin,
        source,
        ports: [],
      } as unknown as Event);
    },
  };
}
