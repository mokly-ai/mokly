import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEPLOYMENT_PATH,
  INDEX_PATH,
} from "../src/catalogue/delivery_paths.js";

import {
  DETAILS_PATH,
  fakeEmbeddedServe,
  HOME_PATH,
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
