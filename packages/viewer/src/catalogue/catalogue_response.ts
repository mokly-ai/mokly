import type {
  ViewerLiveRead,
  ViewerLiveTransport,
  ViewerRead,
  ViewerTransport,
} from "../host/types.js";

import { DeliveryFetchError } from "./sources.js";

/** The catalogue origin and the two ways to request its artifacts. */
export interface CatalogueReadEnvironment {
  baseUrl: string | URL;
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  getTransport?(): ViewerTransport | undefined;
}

/** An environment that can also dispatch reads exclusive to a live source. */
export interface LiveReadEnvironment extends CatalogueReadEnvironment {
  getTransport?(): ViewerLiveTransport | undefined;
}

type ReadInit = RequestInit & { signal: AbortSignal };
type Consumer<T> = (response: Response) => Promise<T> | T;

/** Dispatch a catalogue-origin read, then release any unread response body. */
export function readCatalogueResponse<T>(
  environment: CatalogueReadEnvironment,
  kind: ViewerRead["kind"],
  url: URL,
  init: ReadInit,
  consume: Consumer<T>,
): Promise<T> {
  return readResponse(environment.baseUrl, url, init.signal, consume, () => {
    const transport = environment.getTransport?.();
    return transport
      ? transport({ url: new URL(url), kind, signal: init.signal })
      : environment.fetch(url, init);
  });
}

/** Dispatch a live-only read. Only a render forwards request fields. */
export function readLiveResponse<T>(
  environment: LiveReadEnvironment,
  kind: Exclude<ViewerLiveRead["kind"], ViewerRead["kind"]>,
  url: URL,
  init: ReadInit,
  consume: Consumer<T>,
): Promise<T> {
  const { signal, method, headers, body } = init;
  return readResponse(environment.baseUrl, url, signal, consume, () => {
    const transport = environment.getTransport?.();
    if (!transport) return environment.fetch(url, init);
    return transport({
      url: new URL(url),
      kind,
      signal,
      ...(kind === "render" && method !== undefined ? { method } : {}),
      ...(kind === "render" && headers !== undefined ? { headers } : {}),
      ...(kind === "render" && body !== undefined ? { body } : {}),
    });
  });
}

async function readResponse<T>(
  baseUrl: string | URL,
  url: URL,
  signal: AbortSignal,
  consume: Consumer<T>,
  read: () => Promise<Response>,
): Promise<T> {
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.origin !== new URL(baseUrl).origin ||
    url.username ||
    url.password
  )
    throw new DeliveryFetchError();
  signal.throwIfAborted();
  const response = await read();
  try {
    return await consume(response);
  } finally {
    releaseResponseBody(response);
  }
}

/**
 * Start the cancel of an unread body and ignore its outcome. A host's stream
 * can hold its cancel forever, and a locked body rejects it, so neither may
 * change the consumer's result or error.
 */
function releaseResponseBody(response: Response): void {
  void response.body?.cancel().catch(() => undefined);
}

/** Check the final URL, with path alternatives only for snapshot HTML. */
export function sameResponseUrl(
  responseUrl: string,
  requested: URL,
  acceptedPaths?: readonly string[],
): boolean {
  let received: URL;
  try {
    received = new URL(responseUrl);
  } catch {
    return false;
  }
  if (acceptedPaths === undefined) return received.href === requested.href;
  return (
    received.origin === requested.origin &&
    !received.username &&
    !received.password &&
    received.search === "" &&
    received.hash === "" &&
    acceptedPaths.includes(received.pathname)
  );
}

export function mimeEssence(value: string | null): string | undefined {
  return value?.split(";", 1)[0]?.trim().toLowerCase();
}

/** Read the body up to the byte limit. An oversized body gives undefined. */
export async function readBoundedBody(
  response: Response,
  signal: AbortSignal,
  byteLimit: number,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  signal.throwIfAborted();
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const cancel = (reason?: unknown): void => {
    void reader.cancel(reason).catch(() => undefined);
  };
  const abort = (): void => cancel(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const next = await reader.read();
      signal.throwIfAborted();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > byteLimit) {
        cancel();
        return undefined;
      }
      if (next.value.byteLength > 0) chunks.push(next.value);
    }
  } finally {
    signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
