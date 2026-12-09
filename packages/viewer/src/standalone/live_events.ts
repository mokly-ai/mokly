import type { LiveListener } from "../shell/data_source.js";

const FIRST_RECONNECT_MS = 1_000;
const MAX_RECONNECT_MS = 30_000;

/** Follow Serve. Embedded streams also reopen after a terminal error. */
export function subscribeServeEvents(
  open: () => EventSource,
  listener: LiveListener,
  embeddedOrigin?: string,
): () => void {
  let source: EventSource | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = FIRST_RECONNECT_MS;
  let unavailable = false;

  function reportUnavailable(): void {
    if (unavailable) return;
    unavailable = true;
    listener.unavailable();
  }

  function closeSource(): void {
    const current = source;
    source = undefined;
    current?.close();
  }

  function connect(): void {
    timer = undefined;
    let opened: EventSource;
    try {
      opened = open();
    } catch {
      reportUnavailable();
      return;
    }
    source = opened;
    opened.onmessage = (event: MessageEvent<string>) => {
      if (source !== opened) return;
      if (embeddedOrigin !== undefined && event.origin !== embeddedOrigin) {
        closeSource();
        reportUnavailable();
        return;
      }
      unavailable = false;
      delay = FIRST_RECONNECT_MS;
      listener.message(Number(event.lastEventId), event.data);
    };
    opened.onerror = () => {
      if (source !== opened) return;
      if (embeddedOrigin !== undefined && opened.readyState === opened.CLOSED) {
        closeSource();
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, MAX_RECONNECT_MS);
      }
      reportUnavailable();
    };
  }

  connect();
  return () => {
    clearTimeout(timer);
    closeSource();
  };
}
