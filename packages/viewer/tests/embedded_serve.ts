import { RENDERS_PATH, VIEWER_DIRECTORY } from "@mokly/model";

import {
  DEPLOYMENT_PATH,
  EVENTS_PATH,
  familyDetailPath,
  INDEX_PATH,
  LIVE_PATH,
  removedEntryDetailPath,
} from "../src/catalogue/delivery_paths.js";
import { encodeProps } from "../src/components/codec.js";
import type { ViewerLiveRead, ViewerLiveTransport } from "../src/host/types.js";

import {
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";
import { liveDescriptor } from "./data_fakes.js";

export const SERVE_ORIGIN = "http://127.0.0.1:43127";
export const APP_ORIGIN = "https://app.example";
export const HOME_PATH = "product/browse/home";
export const DETAILS_PATH = "product/browse/details";
export const COMPONENT_PATH = "components/action/default";
/** The family of the component variant, whose file holds its controls. */
export const COMPONENT_FAMILY = "components/action";
export const SELECTION_PATH = `/${VIEWER_DIRECTORY}/diffs/selection`;
export const RENDER_PATH = `/${VIEWER_DIRECTORY}/components/render`;
export const PREVIEW_PATH = `/${RENDERS_PATH}/edited/index.html`;
export const INDEX_URL = new URL(INDEX_PATH, SERVE_ORIGIN).href;

interface ServeRequest {
  url: URL;
  method: string;
  credentials: RequestCredentials | undefined;
  headers: Headers;
  body: RequestInit["body"];
}

class ServeFetchStream {
  readonly readable: ReadableStream<Uint8Array>;
  #controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  closed = false;

  constructor() {
    this.readable = new ReadableStream({
      start: (controller) => {
        this.#controller = controller;
      },
      cancel: () => {
        this.closed = true;
      },
    });
  }

  write(text: string) {
    this.#controller?.enqueue(new TextEncoder().encode(text));
  }

  send(revision: number, deployment: string) {
    this.write(`id:${revision}\ndata:${deployment}\n\n`);
  }

  close() {
    this.closed = true;
    this.#controller?.close();
  }
}

/** Serve answers a single host origin. Record the modes passed to the browser. */
export function fakeEmbeddedServe() {
  const index = rawIndexFixture();
  const details = rawDetailFixtures();
  const descriptor = liveDescriptor("7".repeat(64));
  const generation = new URL(
    `/${VIEWER_DIRECTORY}/diffs/generations/selected/`,
    SERVE_ORIGIN,
  );
  const streams: ServeFetchStream[] = [];
  const requests: ServeRequest[] = [];
  const reads: ViewerLiveRead[] = [];
  const responses = new Map<string, () => Response | Promise<Response>>();
  const detailUrl = (path: string, snapshotId?: string) =>
    new URL(
      snapshotId !== undefined && index.comparisonUrl
        ? removedEntryDetailPath(index.comparisonUrl, path)
        : familyDetailPath(path),
      SERVE_ORIGIN,
    );

  const respond = async (url: URL, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    requests.push({
      url,
      method,
      credentials: init?.credentials,
      headers,
      body: init?.body,
    });
    const pathname = url.pathname;
    if (url.origin !== SERVE_ORIGIN) return reply(url, 404);
    const override = responses.get(url.href);
    if (override) return override();
    if (pathname === `/${INDEX_PATH}`) return json(url, index);
    if (pathname === `/${DEPLOYMENT_PATH}`)
      return json(url, { schemaVersion: 1, deploymentId: index.deploymentId });
    if (pathname === `/${LIVE_PATH}`) return json(url, descriptor);
    if (pathname === `/${EVENTS_PATH}`) {
      const stream = new ServeFetchStream();
      streams.push(stream);
      return reply(url, 200, stream.readable, "text/event-stream");
    }
    if (pathname === SELECTION_PATH)
      return reply(url, 302, undefined, "text/plain", {
        location: generation.pathname,
      });
    if (pathname === generation.pathname) return reply(url, 204);
    if (pathname === PREVIEW_PATH && method === "HEAD") return reply(url, 200);
    if (pathname === RENDER_PATH && method === "POST") {
      if (headers.get("x-mokly-render-token") !== descriptor.render.token)
        return reply(url, 403);
      return json(url, {
        renderId: "edited",
        revision: index.revision,
        previewUrl: PREVIEW_PATH,
        props: encodeProps({ active: true }),
        usage: { status: "ready", slots: [], instances: [], ranges: [] },
      });
    }
    for (const detail of Object.values(details.current))
      if (pathname === detailUrl(detail.path).pathname)
        return json(url, { ...detail, revision: index.revision });
    for (const [id, detail] of Object.entries(details.removed))
      if (pathname === detailUrl(detail.path, id).pathname)
        return method === "HEAD" ? reply(url, 200) : json(url, detail);
    if (pathname.endsWith(".html"))
      return reply(
        url,
        200,
        "<!doctype html><title>Snapshot</title>",
        "text/html",
      );
    return reply(url, 404);
  };
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    return followServeRedirects(url, init, respond);
  };
  const transport: ViewerLiveTransport = (read) => {
    reads.push(read);
    const { url, kind: _kind, ...init } = read;
    return fetch(url, { ...init, credentials: "include" });
  };

  return {
    details,
    detailUrl,
    generation,
    index,
    fetch,
    reads,
    requests,
    responses,
    streams,
    transport,
    goLive(revision = 1) {
      index.revision = revision;
      index.live = { generation: descriptor.generation };
    },
    install() {
      const previousFetch = globalThis.fetch;
      globalThis.fetch = fetch;
      return () => {
        globalThis.fetch = previousFetch;
      };
    },
  };
}

export type EmbeddedServe = ReturnType<typeof fakeEmbeddedServe>;

/** A live component with a control that applies an edit immediately. */
export function editableEmbeddedServe(revision: number): EmbeddedServe {
  const serve = fakeEmbeddedServe();
  serve.goLive(revision);
  const family = serve.details.current[COMPONENT_FAMILY];
  const entry = family?.entries.find(({ path }) => path === COMPONENT_PATH);
  if (!family || !entry) throw new Error("Missing editable component fixture");
  family.controls = { active: { kind: "boolean", label: "Active" } };
  family.propSchema = {
    type: "object",
    properties: { active: { type: "boolean" } },
    required: ["active"],
    additionalProperties: false,
  };
  family.controlOrder = ["active"];
  entry.props = encodeProps({ active: false });
  return serve;
}

export function reply(
  url: URL,
  status: number,
  body?: BodyInit,
  contentType = "application/json",
  fields?: Record<string, string>,
): Response {
  const response = new Response(body, {
    status,
    headers: {
      "access-control-allow-origin": APP_ORIGIN,
      "content-type": contentType,
      ...fields,
    },
  });
  Object.defineProperty(response, "url", { value: url.href });
  return response;
}

export function json(url: URL, value: unknown): Response {
  return reply(url, 200, JSON.stringify(value));
}

/** Apply the fetch redirect mode to Serve's selection response. */
async function followServeRedirects(
  url: URL,
  init: RequestInit | undefined,
  respond: (address: URL, init?: RequestInit) => Promise<Response>,
): Promise<Response> {
  const response = await respond(url, init);
  const location = response.headers.get("location");
  if (response.status !== 302 || location === null) return response;
  if (init?.redirect === "error")
    throw new TypeError("Fetch refused a redirect");
  if (init?.redirect === "manual")
    return Object.defineProperty(Response.error(), "type", {
      value: "opaqueredirect",
    });
  return respond(new URL(location, url), init);
}
