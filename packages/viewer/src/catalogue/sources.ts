/** Index and detail sources and the fetch rules of the shell delivery contract. */

import type {
  CatalogueReadModel,
  DeploymentFileV1,
  EntryDetailV5,
} from "@mokly/model";

import { DEPLOYMENT_PATH } from "./delivery_paths.js";
import { readDeploymentFile } from "./deployment_reader.js";
import { adoptFetchedEntryDetail, readEntryDetail } from "./detail_reader.js";
import {
  adoptFetchedCatalogueIndex,
  readCatalogueIndex,
} from "./index_reader.js";

/** The catalogue index v11 as an object, or its absolute HTTP(S) URL. */
export type IndexSource = CatalogueReadModel | string | URL;
/** One detail file v5 as an object, or its URL on the artifact origin. */
export type DetailResult = EntryDetailV5 | string | URL;
/** A current family by its parent path, or a removed entry by path and snapshot. */
export type DetailSource = (
  entryPath: string,
  snapshotId?: string,
) => DetailResult | Promise<DetailResult>;

/** A JSON route that failed one of the delivery fetch rules. */
export class DeliveryFetchError extends Error {
  constructor(message = "The catalogue data could not be loaded.") {
    super(message);
    this.name = "DeliveryFetchError";
  }
}

/** A source URL is HTTP(S) without userinfo or fragment. */
export function sourceUrl(value: string | URL): URL {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new DeliveryFetchError("The catalogue address is unavailable.");
  return url;
}

/** The fetch function a source uses, injectable for tests. */
export type JsonFetch = (input: URL, init: RequestInit) => Promise<Response>;

declare const fetchedJson: unique symbol;

/** An unvalidated body parsed by this transport. */
export type FetchedJson = { readonly [fetchedJson]: never };

/** One static deployment check. False means another deployment answered. */
export type DeploymentCheck = (signal: AbortSignal) => Promise<boolean>;

/** The result used to stop a comparison or preview after a replacement. */
export class DeploymentChangedError extends Error {
  constructor() {
    super("another deployment answered");
    this.name = "DeploymentChangedError";
  }
}

/**
 * Read JSON with a GET that has no custom headers. The default fetch omits
 * credentials. A shell's fetch applies its credential mode. Reject a response
 * from another origin, a failure status, or another content type.
 */
export async function fetchJson(
  url: URL,
  signal: AbortSignal,
  fetchImpl: JsonFetch = (input, init) => fetch(input, init),
): Promise<{ value: FetchedJson; url: URL }> {
  const response = await fetchImpl(url, { credentials: "omit", signal });
  return readJsonResponse(url, signal, response);
}

/** Apply the delivery checks to a JSON response from the selected transport. */
export async function readJsonResponse(
  url: URL,
  signal: AbortSignal,
  response: Response,
): Promise<{ value: FetchedJson; url: URL }> {
  const final = new URL(response.url || url.href);
  const type = response.headers.get("content-type") ?? "";
  if (
    !response.ok ||
    final.origin !== url.origin ||
    !/^application\/json(?:\s*;|$)/i.test(type.trim())
  )
    throw new DeliveryFetchError();
  const value: FetchedJson = await response.json();
  signal.throwIfAborted();
  return { value, url: final };
}

/** Read the optional deployment file. Unreadable files do not affect browsing. */
export async function loadDeploymentFile(
  root: URL,
  signal: AbortSignal,
  fetchImpl?: JsonFetch,
): Promise<DeploymentFileV1 | undefined> {
  try {
    const { value } = await fetchJson(
      new URL(DEPLOYMENT_PATH, root),
      signal,
      fetchImpl,
    );
    return readDeploymentFile(value);
  } catch (error) {
    if (signal.aborted) throw error;
    return undefined;
  }
}

/** Build a deployment check for a static catalogue origin. */
export function deploymentCheck(
  expected: string,
  load: (signal: AbortSignal) => Promise<DeploymentFileV1 | undefined>,
  changed: () => void,
): DeploymentCheck {
  return async (signal) => {
    const deployment = await load(signal);
    if (deployment === undefined || deployment.deploymentId === expected)
      return true;
    changed();
    return false;
  };
}

/** One validated index and the origin root its artifact paths resolve at. */
export interface LoadedIndex {
  index: CatalogueReadModel;
  root: URL;
}

/** Validate an object source with its base URL, or fetch a URL source. */
export async function loadIndexSource(
  source: IndexSource,
  baseUrl: string | URL | undefined,
  signal: AbortSignal,
  fetchImpl?: JsonFetch,
): Promise<LoadedIndex> {
  if (isObjectSource(source)) return readObjectSource(source, baseUrl);
  if (baseUrl !== undefined)
    throw new DeliveryFetchError(
      "Only a catalogue object accepts a base address.",
    );
  const { value, url } = await fetchJson(sourceUrl(source), signal, fetchImpl);
  return { index: adoptFetchedCatalogueIndex(value), root: new URL("/", url) };
}

/** Resolve one detail result, fetching a URL only on the artifact origin. */
export async function loadDetailResult(
  result: DetailResult,
  root: URL,
  signal: AbortSignal,
  fetchImpl?: JsonFetch,
): Promise<EntryDetailV5> {
  if (typeof result === "object" && !(result instanceof URL))
    return readEntryDetail(result);
  const url = sourceUrl(new URL(result, root));
  if (url.origin !== root.origin) throw new DeliveryFetchError();
  const { value } = await fetchJson(url, signal, fetchImpl);
  return adoptFetchedEntryDetail(value);
}

/** An index object can validate synchronously before a React effect starts. */
export function isObjectSource(
  source: IndexSource,
): source is CatalogueReadModel {
  return typeof source === "object" && !(source instanceof URL);
}

/** The object-source boundary used by both immediate and asynchronous loading. */
export function readObjectSource(
  source: CatalogueReadModel,
  baseUrl: string | URL | undefined,
): LoadedIndex {
  if (baseUrl === undefined)
    throw new DeliveryFetchError("The catalogue needs its artifact address.");
  return {
    index: readCatalogueIndex(source),
    root: new URL("/", sourceUrl(baseUrl)),
  };
}
