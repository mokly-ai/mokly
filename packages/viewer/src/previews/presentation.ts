/** Fetch and prepare viewer-owned document presentations. */

import { currentDocumentPath } from "@mokly/model";

import {
  mimeEssence,
  readBoundedBody,
  readCatalogueResponse,
  sameResponseUrl,
  type CatalogueReadEnvironment,
  type LiveReadEnvironment,
} from "../catalogue/catalogue_response.js";
import type { ViewerRead } from "../host/types.js";
import { snapshotSidePath } from "../navigation/routes.js";
import type { ComparisonDelivery } from "../shell/comparison_context.js";

import {
  presentSnapshotDocument,
  snapshotDocumentBase,
} from "./presentation_document.js";
import { loadSnapshotFonts, type SnapshotFont } from "./presentation_fonts.js";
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
  /** Loaded faces to register in the sandboxed document for an embedded live source. */
  fonts?: readonly SnapshotFont[];
}

/** Browser boundaries injected into the presentation pipeline. */
export interface SnapshotPresentationEnvironment extends CatalogueReadEnvironment {
  embeddedLive?: LiveReadEnvironment;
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
    const doc = environment.parse(html);
    const fonts = environment.embeddedLive
      ? await loadSnapshotFonts(
          doc,
          snapshotDocumentBase(doc, address),
          environment.embeddedLive,
          signal,
        )
      : [];
    const presentation = presentSnapshotDocument(doc, address, source, (html) =>
      environment.parse(html),
    );
    return fonts.length ? { ...presentation, fonts } : presentation;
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
  return readCatalogueResponse(
    environment,
    kind,
    source,
    {
      credentials: delivery.kind === "pinned" ? "omit" : "same-origin",
      headers: { accept: "text/html" },
      signal,
    },
    async (response) => {
      if (
        !response.ok ||
        !sameResponseUrl(
          response.url,
          source,
          snapshotResponsePaths(source.pathname),
        ) ||
        mimeEssence(response.headers.get("content-type")) !== "text/html"
      )
        return unavailable(failureCopy);
      const bytes = await readBoundedBody(
        response,
        signal,
        MAX_SNAPSHOT_DOCUMENT_BYTES,
      );
      if (!bytes)
        throw new RangeError("The snapshot document exceeds the body limit.");
      return new TextDecoder().decode(bytes);
    },
  );
}

function snapshotResponsePaths(path: string): string[] {
  const paths = [path];
  if (path.endsWith(".html")) paths.push(path.slice(0, -".html".length));
  if (path.endsWith("/index.html")) {
    const directory = path.slice(0, -"index.html".length);
    paths.push(directory, directory.slice(0, -1));
  }
  return paths;
}

function unavailable(message: string): never {
  throw new Error(message);
}
