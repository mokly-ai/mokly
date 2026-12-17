import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import type { DetachedWindowAPI } from "happy-dom";

import { fixtureDetail, fixtureIndex } from "./catalogue-file-fixture";

declare const happyDOM: DetachedWindowAPI;

const generation = "7".repeat(64);

export function setPageAddress(t: TestContext, address: string) {
  const previous = window.location.href;
  happyDOM.setURL(address);
  t.after(() => happyDOM.setURL(previous));
}

/** Speak Serve's index, entry detail, descriptor and event routes over Fetch. */
export function localServe(
  t: TestContext,
  origins: ReadonlyMap<string, number>,
) {
  const index = fixtureIndex();
  const detail = fixtureDetail("guide");
  const requests: {
    url: string;
    credentials: RequestCredentials | undefined;
  }[] = [];
  const fetchServe: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push({ url: url.href, credentials: init?.credentials });
    const schemaVersion = origins.get(url.origin);
    assert.notEqual(schemaVersion, undefined, `unexpected fetch ${url.href}`);

    function respond() {
      switch (url.pathname) {
        case "/mokly-viewer/index.json":
          return Response.json({
            ...index,
            schemaVersion,
            live: { generation },
          });
        case "/mokly-viewer/entries/guide.json":
          return Response.json(detail);
        case "/mokly-viewer/live.json":
          return Response.json({
            schemaVersion: 3,
            generation,
            render: { token: "local-render-token" },
          });
        case "/mokly-viewer/events":
          return new Response(new ReadableStream<Uint8Array>(), {
            headers: { "content-type": "text/event-stream" },
          });
        default:
          return new Response(null, { status: 404 });
      }
    }
    const response = respond();
    Object.defineProperty(response, "url", { value: url.href });
    return response;
  };
  t.mock.method(globalThis, "fetch", fetchServe);
  return requests;
}
