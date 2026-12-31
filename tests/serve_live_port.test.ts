import assert from "node:assert/strict";
import { request } from "node:http";
import test from "node:test";

import {
  compileCount,
  counterRoute,
  descriptor,
  descriptorRoute,
  generated,
  liveDirectory,
  liveModule,
  liveOrigin,
  probeRoute,
  serveLiveFiles,
} from "./helpers/live_serve.js";
import { consumer, serve } from "./helpers/mokly_serve.js";

const refused = [
  "/",
  "/index.html",
  "/404.html",
  "/view/counter/",
  "/mokly-viewer/index.json",
  "/mokly-viewer/entries/counter.json",
  "/mokly-viewer/deployment.json",
  descriptorRoute,
  "/mokly-viewer/build.json",
  "/mokly-viewer/events",
  "/mokly-viewer/diffs/selection?path=counter",
  "/mokly-viewer/diffs/generations/example/snapshots/before/documents/removed/index.mobile.html",
  "/mokly-viewer/components/render",
  "/mokly-viewer/components/renders/example/index.html",
  "/mokly-viewer/client/shell.js",
  "/mokly-viewer/client/frame-probe.js.map",
  "/static/unreached.svg",
  `${generated}/unknown/index.mobile.html`,
  `${liveDirectory}/absent.mjs`,
];

function hostRequest(url: string, host: string, signal: AbortSignal) {
  return new Promise<number | undefined>((resolve, reject) => {
    const call = request(url, { headers: { host }, signal }, (response) => {
      response.resume();
      response.once("end", () => resolve(response.statusCode));
    });
    call.once("error", reject);
    call.end();
  });
}

test(
  "the automatic live port serves only current frame resources and closes with Serve",
  { timeout: 60_000 },
  async (context) => {
    const root = await consumer(context, serveLiveFiles);
    const server = await serve(context, root, process.env, ["--debug-timings"]);
    const main = await server.ready();
    const origin = await liveOrigin(main, context.signal);
    const read = (path: string, init?: RequestInit) =>
      fetch(origin + path, { signal: context.signal, ...init });
    const frames = (response: Response) => {
      assert.equal(
        response.headers.get("content-security-policy"),
        `frame-ancestors 'self' ${main} http://localhost:${new URL(main).port}; form-action 'none'`,
      );
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.has("access-control-allow-origin"), false);
      assert.equal(response.headers.has("x-mokly-render-token"), false);
    };
    const document = await read(counterRoute);
    assert.equal(document.status, 200);
    frames(document);
    const html = await document.text();
    const module = liveModule(html);
    assert.match(html, /client\/frame-probe\.js/u);
    assert.match(html, /Count: 0/u);
    assert.doesNotMatch(html, /renderToken/u);
    const base = await fetch(main + counterRoute, { signal: context.signal });
    assert.doesNotMatch(await base.text(), /data-mokly-live-map/u);
    const probe = await read(probeRoute, { method: "HEAD" });
    assert.equal(probe.status, 200);
    frames(probe);
    assert.equal(await probe.text(), "");
    const style = /href="([^"]+\/styles\/[^"]+)"/u.exec(html)?.[1];
    assert.ok(style, "the document links its generated stylesheet");
    for (const path of [
      new URL(style, origin + counterRoute).pathname,
      `${generated}/assets/bundled.svg`,
      "/static/reached.svg",
    ]) {
      const file = await read(path);
      frames(file);
      assert.equal(file.status, 200, path);
      assert.ok((await file.arrayBuffer()).byteLength > 0, path);
    }

    for (const path of refused) {
      const response = await read(path, { method: "HEAD" });
      frames(response);
      assert.equal(response.status, 404, path);
      assert.equal(await response.text(), "");
    }
    for (const method of ["POST", "OPTIONS"]) {
      const response = await read(counterRoute, {
        method,
        headers: { origin: main },
      });
      frames(response);
      assert.equal(response.status, 405);
      assert.equal(response.headers.get("allow"), "GET, HEAD");
      await response.text();
    }
    const url = origin + probeRoute;
    const livePort = new URL(origin).port;
    assert.equal(
      await hostRequest(url, `localhost:${livePort}`, context.signal),
      200,
    );
    for (const host of [
      `localhost:${new URL(main).port}`,
      `example.test:${livePort}`,
    ])
      assert.equal(await hostRequest(url, host, context.signal), 403);

    const table = `${liveDirectory}/links.mobile.light.json`;
    const identity = await read(table, {
      headers: { "accept-encoding": "identity" },
    });
    const gzip = await read(table, { headers: { "accept-encoding": "gzip" } });
    for (const response of [identity, gzip]) {
      frames(response);
      assert.equal(response.status, 200);
      assert.match(
        response.headers.get("content-type") ?? "",
        /application\/json/u,
      );
      assert.match(response.headers.get("vary") ?? "", /Accept-Encoding/iu);
      assert.equal(response.headers.get("cache-control"), "no-cache");
    }
    assert.deepEqual(await identity.json(), await gzip.json());
    assert.equal(gzip.headers.get("content-encoding"), "gzip");
    assert.notEqual(identity.headers.get("etag"), gzip.headers.get("etag"));
    const retained = await read(table, {
      headers: {
        "accept-encoding": "gzip",
        "if-none-match": gzip.headers.get("etag")!,
      },
    });
    frames(retained);
    assert.equal(retained.status, 304);
    assert.equal(retained.headers.get("etag"), gzip.headers.get("etag"));
    assert.equal(await retained.text(), "");
    const mainModule = await fetch(main + module, { signal: context.signal });
    assert.equal(mainModule.status, 404);
    await mainModule.text();
    const { render } = await descriptor(main, context.signal);
    const edit = await fetch(new URL(render.url, main), {
      method: "POST",
      headers: { origin, "x-mokly-render-token": render.token },
      signal: context.signal,
    });
    assert.equal(edit.status, 403);
    assert.equal(edit.headers.has("access-control-allow-origin"), false);
    await edit.text();
    assert.equal(compileCount(server.output.stderr), 0);

    await server.close();
    await assert.rejects(read(probeRoute), { name: "TypeError" });
  },
);

test(
  "an external host receives live resources on the main port only",
  { timeout: 60_000 },
  async (context) => {
    const root = await consumer(context, serveLiveFiles);
    const host = "https://host.example";
    const server = await serve(context, root, process.env, [
      "--host-origin",
      host,
    ]);
    const main = await server.ready();
    assert.equal((await descriptor(main, context.signal)).livePort, undefined);
    const response = await fetch(main + counterRoute, {
      signal: context.signal,
    });
    assert.equal(response.status, 200);
    const module = liveModule(await response.text());
    const script = await fetch(main + module, {
      signal: context.signal,
      headers: { origin: host },
    });
    assert.equal(script.status, 200);
    assert.equal(script.headers.get("access-control-allow-origin"), host);
    await script.text();
    await server.close();
  },
);
