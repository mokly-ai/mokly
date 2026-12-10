import {
  mimeEssence,
  readCatalogueResponse,
  sameResponseUrl,
  type CatalogueReadEnvironment,
} from "../catalogue/catalogue_response.js";
import { EVENTS_PATH } from "../catalogue/delivery_paths.js";
import { DeliveryFetchError } from "../catalogue/sources.js";
import type { LiveListener } from "../shell/data_source.js";

const FIRST_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 30_000;

/** Own the streaming request and every retry for an embedded live source. */
export function subscribeLiveEvents(
  environment: CatalogueReadEnvironment,
  listener: LiveListener,
): () => void {
  const url = new URL(EVENTS_PATH, environment.baseUrl);
  const controller = new AbortController();
  const { signal } = controller;
  let delay = FIRST_RECONNECT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unavailable = false;

  async function connect(): Promise<void> {
    if (signal.aborted) return;
    try {
      await readCatalogueResponse(
        environment,
        "events",
        url,
        { cache: "no-store", redirect: "error", signal },
        async (response) => {
          signal.throwIfAborted();
          if (
            response.status !== 200 ||
            !sameResponseUrl(response.url, url) ||
            mimeEssence(response.headers.get("content-type")) !==
              "text/event-stream" ||
            !response.body
          )
            throw new DeliveryFetchError();
          delay = FIRST_RECONNECT_MS;
          unavailable = false;
          await readEvents(response.body, signal, listener.message);
        },
      );
    } catch {
      // A refused or interrupted request uses the same retry as a closed stream.
    }
    if (signal.aborted) return;
    timer = setTimeout(() => void connect(), delay);
    delay = Math.min(delay * 2, MAX_RECONNECT_MS);
    if (!unavailable) {
      unavailable = true;
      listener.unavailable();
    }
  }

  void connect();
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}

/** Parse the default message events, including fields split across chunks. */
async function readEvents(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  message: LiveListener["message"],
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const abort = () => {
    void reader.cancel(signal.reason).catch(() => undefined);
  };
  signal.addEventListener("abort", abort, { once: true });
  let buffer = "";
  let skipLineFeed = false;
  let id = "";
  let event = "";
  let data: string[] = [];

  function line(value: string): void {
    if (!value) {
      if (data.length && (!event || event === "message"))
        message(Number(id), data.join("\n"));
      data = [];
      event = "";
      return;
    }
    const colon = value.indexOf(":");
    const field = colon < 0 ? value : value.slice(0, colon);
    const text = colon < 0 ? "" : value.slice(colon + 1).replace(/^ /, "");
    if (field === "id" && !text.includes("\0")) id = text;
    if (field === "event") event = text;
    if (field === "data") data.push(text);
  }

  try {
    while (!signal.aborted) {
      const next = await reader.read();
      if (signal.aborted) return;
      let text = decoder.decode(next.value, { stream: !next.done });
      if (text !== "" && skipLineFeed) {
        if (text.startsWith("\n")) text = text.slice(1);
        skipLineFeed = false;
      }
      buffer += text;
      let start = 0;
      for (const match of buffer.matchAll(/\r\n|\r|\n/g)) {
        line(buffer.slice(start, match.index));
        if (signal.aborted) return;
        start = match.index + match[0].length;
      }
      if (next.done) return;
      if (buffer.endsWith("\r")) skipLineFeed = true;
      buffer = buffer.slice(start);
    }
  } finally {
    signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}
