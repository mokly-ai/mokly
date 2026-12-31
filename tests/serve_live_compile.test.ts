import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { familyDetailPath } from "../packages/viewer/src/catalogue/delivery_paths.js";
import { detailFileId } from "../packages/viewer/src/catalogue/detail_fences.js";

import { liveMarkers } from "./helpers/live_catalogue.js";
import {
  compileCount,
  compileEnded,
  counterRoute,
  counterSource,
  descriptor,
  generated,
  liveModule,
  liveOrigin,
  otherRoute,
  serveLiveDetail,
  serveLiveFiles,
  serveLiveIndex,
  waitForLiveGeneration,
} from "./helpers/live_serve.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";

test(
  "concurrent first requests share one compile and a source edit compiles on demand",
  { timeout: 90_000 },
  async (context) => {
    const root = await consumer(context, serveLiveFiles);
    const server = await serve(
      context,
      root,
      process.env,
      ["--debug-timings"],
      true,
    );
    const main = await server.ready();
    const origin = await liveOrigin(main, context.signal);
    const read = async (route: string, status = 200) => {
      const response = await fetch(origin + route, { signal: context.signal });
      assert.equal(response.status, status, route);
      return response.text();
    };
    const initial = await serveLiveDetail(main, "counter", context.signal);
    const { generation } = await descriptor(main, context.signal);
    const index = await serveLiveIndex(main, context.signal);
    assert.deepEqual(liveMarkers(index, "counter"), [true, true]);
    const first = liveModule(await read(counterRoute));
    const other = liveModule(await read(otherRoute));
    assert.notEqual(other, first);
    assert.equal(compileCount(server.output.stderr), 0);
    const [compiled] = await Promise.all([read(first), read(other)]);
    assert.match(compiled, /\bas start\b/u);
    await server.wait("stderr", compileEnded);
    assert.equal(compileCount(server.output.stderr), 1);
    assert.equal(await read(first), compiled);
    assert.equal(compileCount(server.output.stderr), 1);

    await fs.writeFile(
      path.join(root, "specs/counter.mockup.tsx"),
      counterSource.replace("Count: ", "Edited count: "),
    );
    await waitForLiveGeneration(main, generation, context.signal);
    const edited = await serveLiveDetail(main, "counter", context.signal);
    assert.notEqual(
      edited.views[0]?.documentKey,
      initial.views[0]?.documentKey,
    );
    assert.equal(await liveOrigin(main, context.signal), origin);
    const document = await read(counterRoute);
    assert.match(document, /Edited count: 0/u);
    const next = liveModule(document);
    assert.notEqual(next, first);
    await read(first, 404);
    assert.equal(compileCount(server.output.stderr), 1);
    assert.notEqual(await read(next), compiled);
    await server.close();
    assert.equal(compileCount(server.output.stderr), 2);
  },
);

test(
  "a failed saved render withdraws its index markers without a browser compile",
  { timeout: 60_000 },
  async (context) => {
    const root = await consumer(context, {
      ...serveLiveFiles,
      "specs/failed.mockup.ts": `import { defineScreen } from "@mokly/mokly";
      export default defineScreen({
        path: "failed", title: "Failed", description: "",
        render() { throw new Error("fixture render failure"); },
      });`,
    });
    const server = await serve(context, root, process.env, ["--debug-timings"]);
    const { signal } = context;
    const main = await server.ready();
    const origin = await liveOrigin(main, signal);
    const events = await fetch(`${main}/mokly-viewer/events`, { signal });
    assert.equal(events.status, 200);
    const stream = events.body!.getReader();
    try {
      for (;;) {
        const detail = await serveLiveDetail(main, "failed", signal);
        if (detail.views.every((view) => view.usage.status === "unavailable"))
          break;
        assert.equal((await stream.read()).done, false);
      }
    } finally {
      await stream.cancel();
    }
    const index = await serveLiveIndex(main, signal);
    assert.deepEqual(liveMarkers(index, "failed"), [undefined, undefined]);
    assert.deepEqual(liveMarkers(index, "counter"), [true, true]);
    const document = await fetch(
      `${origin}${generated}/failed/index.mobile.html`,
      {
        signal,
      },
    );
    assert.equal(document.status, 500);
    assert.doesNotMatch(await document.text(), /data-mokly-live-map/u);
    await server.close();
    assert.equal(compileCount(server.output.stderr), 0);
  },
);

test(
  "a missing browser module warns once and removes only its index markers",
  { timeout: 60_000 },
  async (context) => {
    const root = await consumer(context, {
      ...serveLiveFiles,
      "specs/node.mockup.tsx": `import path from "node:path";
      import React from "react";
      import { defineScreen } from "@mokly/mokly";
      export default defineScreen({
        path: "native", title: "Native", description: "",
        render: () => <p>{path.posix.basename("folder/static-fallback")}</p>,
      });`,
    });
    const server = await serve(context, root, process.env, ["--debug-timings"]);
    const main = await server.ready();
    const origin = await liveOrigin(main, context.signal);
    const request = { path: "native" };
    const { signal } = context;
    const initial = await completed(main, signal, request.path, fetch, {
      settledUsage: true,
    });
    const readDetail = async (revision: number) => {
      const response = await fetch(
        `${main}/${familyDetailPath(request.path)}`,
        {
          signal,
        },
      );
      assert.equal(response.status, 200);
      const bytes = await response.text();
      const stamp = `"revision":${revision},`;
      assert.ok(bytes.includes(stamp));
      return bytes.replace(stamp, "");
    };
    const detailBytes = await readDetail(initial.index.revision);
    assert.deepEqual(liveMarkers(initial.index, "native"), [true, true]);
    assert.doesNotMatch(detailBytes, /"live":/u);
    const route = "/static/mokly-generated/native/index.mobile.html";
    const read = (path: string) =>
      fetch(origin + path, { signal: context.signal });
    const module = liveModule(await (await read(route)).text());
    for (const response of await Promise.all([read(module), read(module)])) {
      assert.equal(response.status, 404);
      await response.text();
    }
    const fallback = await serveLiveIndex(main, signal);
    assert.ok(fallback.revision > initial.index.revision);
    assert.deepEqual(liveMarkers(fallback, "native"), [undefined, undefined]);
    assert.deepEqual(liveMarkers(fallback, "counter"), [true, true]);
    assert.equal(detailFileId(fallback, request), initial.detail.detailId);
    assert.equal(await readDetail(fallback.revision), detailBytes);
    const staticHtml = await (await read(route)).text();
    assert.match(staticHtml, /static-fallback/u);
    assert.doesNotMatch(staticHtml, /data-mokly-live-map/u);
    await server.close();
    assert.equal(compileCount(server.output.stderr), 1);
    assert.equal(
      server.output.stderr.match(/reached a Node built-in/gu)?.length,
      1,
    );
  },
);
