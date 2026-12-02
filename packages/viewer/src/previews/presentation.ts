/** Fetch and prepare viewer-owned document presentations. */

import { currentDocumentPath } from "@mokly/model";

import { DeliveryFetchError } from "../catalogue/sources.js";
import type { ViewerRead, ViewerTransport } from "../host/types.js";
import { snapshotSidePath } from "../navigation/routes.js";
import type { ComparisonDelivery } from "../shell/comparison_context.js";

import { presentSnapshotDocument } from "./presentation_document.js";
import { confinedDocument, snapshotGeneration } from "./snapshot_address.js";

/** Maximum snapshot HTML body accepted by the viewer. */
export const MAX_SNAPSHOT_DOCUMENT_BYTES = 67_108_864;

/** The pane address, fetched address, and transformed `srcdoc` of one document. */
export interface SnapshotPresentation {
  /** The address against which the document's resources resolve. */
  snapshotAddress: string;
  /** The requested source address, before provider URL normalization. */
  sourceAddress: string;
  /** Inert HTML serialization presented by the viewer-owned frame. */
  srcdoc: string;
}

/** Fetch and transport boundaries for viewer-owned snapshot reads. */
export interface SnapshotReadEnvironment {
  /** Configured catalogue source whose origin owns the generation. */
  baseUrl: string | URL;
  /** Fetch one confined document. */
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  getTransport?(): ViewerTransport | undefined;
}

/** Browser boundaries injected into the presentation pipeline. */
export interface SnapshotPresentationEnvironment extends SnapshotReadEnvironment {
  /** Parse HTML into an inert document. */
  parse(source: string): Document;
}

/** A per-generation cache of accepted presentations. */
export interface SnapshotPresentationLoader {
  /** Load one confined document, with a separate source for a pinned before pane. */
  load(
    snapshotAddress: string,
    signal: AbortSignal,
    sourceAddress?: string,
  ): Promise<SnapshotPresentation>;
}

interface Pending<T> {
  promise: Promise<T>;
  signal: AbortSignal;
}

interface PendingPresentation extends Pending<SnapshotPresentation> {
  sourceAddress: string;
}

const COMPARISON_UNAVAILABLE = "The comparison is unavailable.";
const PREVIOUS_VERSION_UNAVAILABLE = "The previous version is unavailable.";

/** Dispatch a catalogue-origin read and give the transport a URL copy. */
export function readSnapshot(
  environment: SnapshotReadEnvironment,
  kind: ViewerRead["kind"],
  url: URL,
  init: RequestInit & { signal: AbortSignal },
): Promise<Response> {
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.origin !== new URL(environment.baseUrl).origin ||
    url.username ||
    url.password
  )
    throw new DeliveryFetchError();
  const transport = environment.getTransport?.();
  if (!transport) return environment.fetch(url, init);
  const { signal } = init;
  signal.throwIfAborted();
  return transport({ url: new URL(url), kind, signal });
}

/** Create one cache for a removed preview or comparison. */
export function createSnapshotPresentationLoader(
  generationAddress: string | URL,
  purpose: "comparison" | "removed-preview",
  delivery: ComparisonDelivery,
  environment: SnapshotPresentationEnvironment,
): SnapshotPresentationLoader {
  const kind = purpose === "comparison" ? "comparison" : "previous-version";
  const failureCopy =
    purpose === "comparison"
      ? COMPARISON_UNAVAILABLE
      : PREVIOUS_VERSION_UNAVAILABLE;
  const generation = snapshotGeneration(
    generationAddress,
    environment.baseUrl,
    failureCopy,
  );
  const before = [new URL(snapshotSidePath("before"), generation)];
  const current =
    purpose === "comparison" && delivery.kind === "pinned"
      ? [new URL(`/${currentDocumentPath("")}`, generation)]
      : [];
  const prefixes = [...before, ...current];
  if (purpose === "comparison" && delivery.kind === "live")
    prefixes.push(new URL(snapshotSidePath("after"), generation));
  const fetches = new Map<string, Pending<string>>();
  const cache = new Map<string, PendingPresentation | SnapshotPresentation>();
  function readSource(source: URL, signal: AbortSignal): Promise<string> {
    const previous = fetches.get(source.href);
    if (previous && !previous.signal.aborted) return previous.promise;
    const promise = fetchDocument(
      source,
      kind,
      delivery,
      environment,
      signal,
      failureCopy,
    ).finally(() => {
      if (fetches.get(source.href)?.promise === promise)
        fetches.delete(source.href);
    });
    fetches.set(source.href, { promise, signal });
    return promise;
  }
  return {
    async load(snapshotAddress, signal, sourceAddress) {
      const requested = confinedDocument(
        snapshotAddress,
        generation,
        sourceAddress === undefined ? prefixes : before,
        failureCopy,
      );
      const source =
        sourceAddress === undefined
          ? requested
          : confinedDocument(sourceAddress, generation, current, failureCopy);
      const cached = cache.get(requested.href);
      if (cached?.sourceAddress === source.href) {
        if ("srcdoc" in cached) return cached;
        if (!cached.signal.aborted) return cached.promise;
      }
      const pending: PendingPresentation = {
        sourceAddress: source.href,
        promise: loadPresentation(
          requested.href,
          source.href,
          readSource(source, signal),
          environment,
          signal,
          failureCopy,
        ),
        signal,
      };
      cache.set(requested.href, pending);
      try {
        const presentation = await pending.promise;
        signal.throwIfAborted();
        if (cache.get(requested.href) === pending)
          cache.set(requested.href, presentation);
        return presentation;
      } catch (error) {
        if (cache.get(requested.href) === pending) cache.delete(requested.href);
        throw error;
      }
    },
  };
}

async function loadPresentation(
  address: string,
  source: string,
  body: Promise<string>,
  environment: SnapshotPresentationEnvironment,
  signal: AbortSignal,
  failureCopy: string,
): Promise<SnapshotPresentation> {
  try {
    const html = await body;
    signal.throwIfAborted();
    return presentSnapshotDocument(
      environment.parse(html),
      address,
      source,
      (html) => environment.parse(html),
    );
  } catch {
    signal.throwIfAborted();
    return unavailable(failureCopy);
  }
}

async function fetchDocument(
  source: URL,
  kind: ViewerRead["kind"],
  delivery: ComparisonDelivery,
  environment: SnapshotPresentationEnvironment,
  signal: AbortSignal,
  failureCopy: string,
): Promise<string> {
  signal.throwIfAborted();
  const response = await readSnapshot(environment, kind, source, {
    credentials: delivery.kind === "pinned" ? "omit" : "same-origin",
    headers: { accept: "text/html" },
    signal,
  });
  if (
    !response.ok ||
    !sameResponseUrl(response.url, source) ||
    mimeEssence(response.headers.get("content-type")) !== "text/html"
  )
    return unavailable(failureCopy);
  return readBoundedBody(response, signal);
}

function sameResponseUrl(responseUrl: string, requested: URL): boolean {
  let received: URL;
  try {
    received = new URL(responseUrl);
  } catch {
    return false;
  }
  const extensionless = requested.pathname.endsWith(".html")
    ? requested.pathname.slice(0, -".html".length)
    : undefined;
  const directory = requested.pathname.endsWith("/index.html")
    ? requested.pathname.slice(0, -"index.html".length)
    : undefined;
  return (
    received.origin === requested.origin &&
    !received.username &&
    !received.password &&
    received.search === "" &&
    received.hash === "" &&
    (received.pathname === requested.pathname ||
      received.pathname === extensionless ||
      (directory !== undefined &&
        (received.pathname === directory ||
          received.pathname === directory.slice(0, -1))))
  );
}

function mimeEssence(value: string | null): string | undefined {
  return value?.split(";", 1)[0]?.trim().toLowerCase();
}

async function readBoundedBody(
  response: Response,
  signal: AbortSignal,
): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  signal.throwIfAborted();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const abort = (): void => {
    void reader.cancel(signal.reason).catch(() => undefined);
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const next = await reader.read();
      signal.throwIfAborted();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > MAX_SNAPSHOT_DOCUMENT_BYTES) {
        await cancelReader(reader);
        throw new RangeError("The snapshot document exceeds the body limit.");
      }
      chunks.push(next.value);
    }
  } finally {
    signal.removeEventListener("abort", abort);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function cancelReader(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Promise<void> {
  try {
    await reader.cancel();
  } catch {
    return;
  }
}

function unavailable(message: string): never {
  throw new Error(message);
}
