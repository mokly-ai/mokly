import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  compileCount,
  compileEnded,
  counterRoute,
  counterSource,
  descriptor,
  liveModule,
  liveOrigin,
  otherRoute,
  serveLiveDetail,
  serveLiveFiles,
  waitForLiveGeneration,
} from "./helpers/live_serve.js";
import { consumer, serve } from "./helpers/mokly_serve.js";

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
    assert.ok(initial.views.every(({ live }) => live === true));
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
  "a missing browser module warns once and removes only the affected live markers",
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
    const initial = await serveLiveDetail(main, "native", context.signal);
    assert.ok(initial.views.every(({ live }) => live === true));
    const route = "/static/mokly-generated/native/index.mobile.html";
    const read = (path: string) =>
      fetch(origin + path, { signal: context.signal });
    const module = liveModule(await (await read(route)).text());
    for (const response of await Promise.all([read(module), read(module)])) {
      assert.equal(response.status, 404);
      await response.text();
    }
    const fallback = await serveLiveDetail(main, "native", context.signal);
    assert.ok(fallback.views.every(({ live }) => live === undefined));
    const healthy = await serveLiveDetail(main, "counter", context.signal);
    assert.ok(healthy.views.every(({ live }) => live === true));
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
