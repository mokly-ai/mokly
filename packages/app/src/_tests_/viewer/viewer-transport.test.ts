import assert from "node:assert/strict";
import { test } from "node:test";

import type { ViewerLiveRead } from "@mokly/viewer";

import { catalogueReads } from "../../viewer/catalogue-source.web";

const generation = new URL(
  `mokly-viewer/diffs/generations/${"a".repeat(64)}/`,
  "https://p-publication.example/",
);
const comparison = {
  kind: "comparison",
  url: new URL("snapshots/before/home.html", generation),
} as const;

function host(
  input: Pick<ViewerLiveRead, "kind" | "url">,
  statuses: readonly number[],
  renew = async () => {},
) {
  const answers = statuses.map((status) => {
    const response = new Response(null, { status });
    Object.defineProperty(response, "url", { value: input.url.href });
    return response;
  });
  const calls: { url: string; init: RequestInit }[] = [];
  let exchanges = 0;
  const reads = catalogueReads(async (url, init) => {
    const answer = answers[calls.length];
    calls.push({ url: url.href, init });
    assert.ok(answer, "the host received an extra read");
    return answer;
  });
  const transport = reads.viewerTransport(async () => {
    exchanges += 1;
    await renew();
  });
  const controller = new AbortController();
  const read: ViewerLiveRead = {
    kind: input.kind,
    url: new URL(input.url),
    signal: controller.signal,
  };
  return {
    answers,
    calls,
    controller,
    read,
    transport,
    exchanges: () => exchanges,
  };
}

for (const [name, statuses, exchangeCount] of [
  [
    "a private viewer read that succeeds sends the cookie and needs no renewal",
    [200],
    0,
  ],
  [
    "a private viewer read renews after 401 and returns the repeated response",
    [401, 200],
    1,
  ],
] as const) {
  test(name, async (t) => {
    const { previewMetadataPath } = await import("@mokly/viewer/data");
    const previousVersion = {
      kind: "previous-version",
      url: new URL(previewMetadataPath("removed-page"), generation),
    } as const;
    for (const input of [comparison, previousVersion]) {
      await t.test(input.kind, async () => {
        const { answers, calls, read, transport, exchanges } = host(
          input,
          statuses,
        );
        const request = {
          url: input.url.href,
          init: { credentials: "include", signal: read.signal },
        };
        assert.equal(await transport(read), answers.at(-1));
        assert.equal(exchanges(), exchangeCount);
        assert.deepEqual(
          calls,
          statuses.map(() => request),
        );
        for (const { init } of calls) assert.equal(init.signal, read.signal);
      });
    }
  });
}

test("a second 401 ends a private viewer read after one renewal", async () => {
  const { answers, calls, read, transport, exchanges } = host(
    comparison,
    [401, 401],
  );
  assert.equal(await transport(read), answers[1]);
  assert.equal(exchanges(), 1);
  const request = {
    url: comparison.url.href,
    init: { credentials: "include", signal: read.signal },
  };
  assert.deepEqual(calls, [request, request]);
});

test("the viewer transport keeps the render POST, headers and body on a retry", async () => {
  const { answers, calls, read, transport } = host(
    {
      kind: "render",
      url: new URL("/mokly-viewer/components/render", generation),
    },
    [401, 200],
  );
  const headers = new Headers({
    "content-type": "application/json",
    "x-mokly-render-token": "render-token",
  });
  const body = '{"entryPath":"components/action/default","revision":1}';
  assert.equal(
    await transport({ ...read, method: "POST", headers, body }),
    answers[1],
  );
  const request = {
    url: read.url.href,
    init: {
      credentials: "include",
      signal: read.signal,
      method: "POST",
      headers,
      body,
    },
  };
  assert.deepEqual(calls, [request, request]);
});

test("a refused viewer renewal fails the read without fetching again", async () => {
  const refusal = new Error("access refused");
  const { calls, read, transport, exchanges } = host(
    comparison,
    [401],
    async () => {
      throw refusal;
    },
  );
  await assert.rejects(transport(read), (error) => error === refusal);
  assert.equal(exchanges(), 1);
  assert.equal(calls.length, 1);
});

test("an aborted viewer read makes no second request after a shared renewal", async () => {
  const started = Promise.withResolvers<void>();
  const exchange = Promise.withResolvers<void>();
  const { calls, read, transport, controller, exchanges } = host(
    comparison,
    [401],
    () => {
      started.resolve();
      return exchange.promise;
    },
  );
  const pending = transport(read);
  await Promise.race([pending, started.promise]);
  assert.equal(exchanges(), 1);
  controller.abort();
  exchange.resolve();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(calls.length, 1);
});
