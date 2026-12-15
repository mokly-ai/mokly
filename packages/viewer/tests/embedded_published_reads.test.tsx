import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEPLOYMENT_PATH,
  INDEX_PATH,
} from "../src/catalogue/delivery_paths.js";
import { serveLiveSource, type ViewerError } from "../src/index.js";

import {
  DETAILS_PATH,
  fakeEmbeddedServe,
  HOME_PATH,
  json,
  reply,
  SERVE_ORIGIN,
} from "./embedded_serve.js";
import { renderEmbeddedServe } from "./embedded_serve_view.js";

test("a published URL viewer uses ordinary fetch for index, detail, deployment and index refresh reads", async (t) => {
  const serve = fakeEmbeddedServe();
  const view = await renderEmbeddedServe(t, serve, {
    defaultSelection: { screenPath: HOME_PATH },
    transport: serve.transport,
  });
  serve.index.revision = 1;
  await view.select({ screenPath: DETAILS_PATH });

  const index = `/${INDEX_PATH}`;
  const deployment = `/${DEPLOYMENT_PATH}`;
  const home = serve.detailUrl(HOME_PATH).pathname;
  const details = serve.detailUrl(DETAILS_PATH).pathname;
  assert.deepEqual(
    serve.requests.map(({ url, credentials }) => [
      url.origin,
      url.pathname,
      credentials,
    ]),
    [index, home, deployment, details, index].map((path) => [
      SERVE_ORIGIN,
      path,
      "omit",
    ]),
  );
  assert.deepEqual(serve.reads, []);
});

test("a live source checks a redirected deployment file on pinned navigation", async (t) => {
  const serve = fakeEmbeddedServe();
  const deployment = new URL(DEPLOYMENT_PATH, SERVE_ORIGIN);
  const final = new URL("/deployment.json", SERVE_ORIGIN);
  const detail = serve.detailUrl(DETAILS_PATH);
  const errors: ViewerError[] = [];
  const view = await renderEmbeddedServe(t, serve, {
    live: serveLiveSource({ origin: SERVE_ORIGIN }),
    transport: serve.transport,
    defaultSelection: { screenPath: HOME_PATH },
    onError: (error) => errors.push(error),
  });
  serve.responses.set(deployment.href, () =>
    reply(deployment, 302, undefined, "text/plain", { location: final.href }),
  );
  serve.responses.set(final.href, () =>
    json(final, { schemaVersion: 1, deploymentId: "4".repeat(64) }),
  );
  serve.responses.set(detail.href, () => reply(detail, 500));
  await view.select({ screenPath: DETAILS_PATH });
  assert.deepEqual(
    serve.reads
      .filter(({ kind }) => kind === "deployment")
      .map(({ url }) => url.href),
    [deployment.href],
  );
  assert.deepEqual(errors, [
    {
      code: "catalogue",
      message: "The catalogue changed. Reload it to see the new version.",
    },
  ]);
  assert.equal(serve.reads.filter(({ kind }) => kind === "index").length, 1);
  assert.equal(serve.streams.length, 0);
});
