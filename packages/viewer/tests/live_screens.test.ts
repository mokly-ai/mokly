/**
 * Where a shell runs live frames, and how long a failure holds, under the
 * live screens contract: a shell with a cross-origin adapter uses that
 * adapter, any other shell uses only the live port that Serve names, on the
 * host name of the page, only a marked view on a live canvas runs live, and
 * a failure holds until a new document key or a retry.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { postMessageAdapter, sameOriginAdapter } from "@mokly/frame";

import { runsLive } from "../src/shell/live_screen_frame.js";
import { ShellLiveScreens } from "../src/shell/live_screens.js";

const LOOPBACK = { hostname: "127.0.0.1", protocol: "http:" };

test("a shell whose adapter opens cross-origin frames runs live frames with it", () => {
  const adapter = postMessageAdapter({ frameOrigin: "https://frames.test" });
  const screens = new ShellLiveScreens(adapter, "https://frames.test");
  for (const port of [undefined, "pending", 4001] as const)
    assert.deepEqual(screens.delivery(port, LOOPBACK), {
      adapter,
      baseUrl: "https://frames.test",
      own: true,
    });
});

test("a same-origin shell runs live frames only on Serve's live port at the page's loopback host, and never when embedded", () => {
  const screens = new ShellLiveScreens(sameOriginAdapter(), undefined);
  assert.equal(screens.delivery(undefined, LOOPBACK), undefined);
  assert.equal(screens.delivery("pending", LOOPBACK), "pending");
  // An embedded shell with a same-origin adapter runs no live frame.
  assert.equal(screens.delivery(4001, LOOPBACK, true), undefined);
  for (const hostname of ["127.0.0.1", "localhost"]) {
    const delivery = screens.delivery(4001, { hostname, protocol: "http:" });
    assert.ok(typeof delivery === "object");
    assert.equal(delivery.baseUrl, `http://${hostname}:4001`);
    assert.equal(delivery.own, false);
    assert.equal(
      delivery.adapter.opening?.(
        new URL(`http://${hostname}:4001/static/mokly-generated/a/index.html`),
        `http://${hostname}:4000`,
        { live: true },
      )?.sandbox,
      "allow-same-origin allow-scripts allow-forms",
    );
    assert.equal(
      screens.delivery(4001, { hostname, protocol: "http:" }),
      delivery,
    );
  }
  for (const location of [
    { hostname: "serve.example", protocol: "http:" },
    { hostname: "127.0.0.1", protocol: "https:" },
  ])
    assert.equal(screens.delivery(4001, location), undefined);
});

test("only a marked view on a live canvas runs live, and never a temporary render", () => {
  const marked = { live: true as const };
  assert.equal(runsLive(marked, true, false), true);
  assert.equal(runsLive(marked, false, false), false);
  assert.equal(runsLive(marked, true, true), false);
  assert.equal(runsLive({}, true, false), false);
  assert.equal(runsLive(undefined, true, false), false);
});

test("a failure holds for its document key until a new key or a retry", () => {
  const screens = new ShellLiveScreens(sameOriginAdapter(), undefined);
  let changes = 0;
  screens.subscribe(() => (changes += 1));
  screens.fail("a", undefined);
  assert.equal(screens.failed("a", undefined), true);
  // The first key that the detail gives becomes the failure's key.
  assert.equal(screens.failed("a", "k1"), true);
  assert.equal(screens.failed("a", "k2"), false);
  assert.equal(screens.failed("b", "k1"), false);
  screens.fail("b", "k1");
  assert.deepEqual(screens.failures(), ["a", "b"]);
  screens.retry(["a"]);
  assert.deepEqual(screens.failures(), ["b"]);
  screens.retry();
  assert.deepEqual(screens.failures(), []);
  assert.equal(changes, 4);
});
