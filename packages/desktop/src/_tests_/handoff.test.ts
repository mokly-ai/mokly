import assert from "node:assert/strict";
import test from "node:test";

import { safeDiagnostic } from "../diagnostics.js";
import { createHandoff, readHandoff } from "../handoff.js";

import { deferred, settled } from "./lifecycle-fixture.js";
import { navigationError } from "./navigation-error.js";

const token = "a".repeat(64);
const address = `mokly://auth/desktop/callback?code=${token}`;
const landing = `mokly-app://desktop/auth/desktop/callback`;
test(`desktop: the scheme validator accepts only the canonical credential form`, () => {
  assert.deepEqual(readHandoff(address), {
    code: token,
    query: "code=" + token,
  });
  for (const invalid of [
    address.replace("desktop/callback?code", "email/callback?token"),
    address + "&extra=1",
    address + `&code=` + token,
    address + "&",
    address.replace("?", "#"),
    address.replace("?code", "#grant"),
    address.replace("callback?", "callback?extra=1&"),
    address.replace("auth/", "other/"),
    address.replace("mokly:", "https:"),
    address.replace("mokly:", "MOKLY:"),
    address.replace("callback?", "callback/?"),
    address.replace("auth/", "auth:80/"),
    address.replace("auth/", "user@auth/"),
    address.replace(token, token.toUpperCase()),
    address.replace(token, token.slice(1)),
    address.replace(token, token + "0"),
    address.replace("code", "%63ode"),
    address.replace("code", "token"),
    address + "\n",
    " " + address,
  ])
    assert.equal(readHandoff(invalid), undefined, invalid.slice(0, 55));
});

test("the scheme accepts repeated OAuth refusals in separate sign-in attempts", async () => {
  const valid = "error=access_denied&error_description=Reader+cancelled";
  const prefix = address.split("?")[0] + "?";
  assert.deepEqual(readHandoff(prefix + valid), { query: valid });
  for (const invalid of [
    "error=",
    valid + "&error=server_error",
    "error=access_denied&code=" + token,
    "error=access_denied&error_description=%00",
    "error=access_denied&error_description=%",
    "error_description=missing+error",
  ])
    assert.equal(readHandoff(prefix + invalid), undefined, invalid);

  const loaded: string[] = [];
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => undefined,
      focus: () => undefined,
      load: async (url) => {
        loaded.push(url);
        handoff.navigated(url);
      },
    }),
    warn: assert.fail,
  });
  assert.equal(handoff.receive(prefix + valid), true);
  await settled();
  assert.equal(handoff.receive(prefix + valid), false);
  handoff.navigated("mokly-app://desktop/sign-in");
  assert.equal(handoff.receive(prefix + valid), true);
  await settled();
  assert.deepEqual(loaded, [
    "about:blank",
    landing + "?" + valid,
    "about:blank",
    landing + "?" + valid,
  ]);
});

test(`desktop: a repeated handoff never reloads the landing or interrupts its exchange`, async () => {
  const loaded: string[] = [];
  let focused = 0;
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => {},
      load: async (url) => {
        loaded.push(url);
        handoff.navigated(url);
      },
      focus: () => {
        focused++;
      },
    }),
    warn: assert.fail,
  });
  assert.equal(handoff.receive(address), true);
  assert.equal(handoff.receive(address), false);
  handoff.navigated(landing);
  const next = address.replace(token, "b".repeat(64));
  assert.equal(handoff.receive(next), false);
  await settled();
  assert.equal(loaded.length, 2);
  handoff.navigated(landing);
  const finish = handoff.started(token);
  assert.ok(finish);
  finish();
  assert.equal(handoff.receive(address), false);
  assert.equal(handoff.receive(next), true);
  await settled();
  handoff.navigated("mokly-app://desktop/new");
  assert.equal(handoff.receive(address.replace(token, "c".repeat(64))), true);
  assert.equal(focused, 3);
  assert.equal(loaded[1], `${landing}?code=${token}`);
});

test(`desktop: a failed handoff warns without logging its one-use credential`, async () => {
  const warnings: string[] = [];
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => {},
      focus: () => {},
      load: async (url) => {
        if (url === "about:blank") return;
        throw navigationError(url);
      },
    }),
    warn: (error) => {
      warnings.push(safeDiagnostic(error));
    },
  });
  assert.equal(handoff.receive(address), true);
  await settled();
  assert.equal(warnings.length, 1);
  assert.equal(
    warnings.some((line) => line.includes(token)),
    false,
  );
  assert.equal(warnings[0], "Desktop operation failed (ERR_ABORTED)");
});

test(`desktop: a failed landing accepts a fresh document for the next credential and guards its exchange`, async () => {
  const captured: string[] = [];
  let current = "mokly-app://desktop/dashboard";
  let finishExchange: (() => void) | undefined;
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => {},
      focus: () => {},
      load: async (url) => {
        const previous = new URL(current);
        previous.search = "";
        const destination = new URL(url);
        const next = new URL(url);
        next.search = "";
        current = url;
        if (url !== "about:blank")
          handoff.navigated("mokly-app://desktop/dashboard");
        handoff.navigated(url);
        if (url === "about:blank") {
          // Reset navigation and an old request's failure cannot admit another token.
          finishExchange?.();
          return;
        }
        if (next.href !== previous.href) {
          const received = destination.searchParams.get("code");
          assert.equal(destination.pathname, `/auth/desktop/callback`);
          assert.equal(destination.hash, "");
          assert.ok(received);
          captured.push(received);
          current = next.href;
          handoff.navigated(current);
          finishExchange = handoff.started(received);
        }
      },
    }),
    warn: assert.fail,
  });
  assert.equal(handoff.receive(address), true);
  await settled();
  assert.deepEqual(captured, [token]);
  const first = finishExchange;
  assert.ok(first);
  first(); // The API has refused the first code; the landing stays mounted.

  const second = "b".repeat(64);
  const third = address.replace(token, "c".repeat(64));
  assert.equal(handoff.receive(address.replace(token, second)), true);
  assert.equal(handoff.receive(third), false);
  await settled();
  assert.deepEqual(captured, [token, second]);
  assert.equal(handoff.receive(address), false);
  assert.equal(handoff.receive(address.replace(token, second)), false);
  handoff.navigated("about:blank");
  first(); // The old request cannot finish the second exchange.
  assert.equal(handoff.started(token), undefined);
  assert.equal(handoff.receive(third), false);
  assert.ok(finishExchange);
  finishExchange();
  assert.equal(handoff.receive(third), true);
  await settled();
  assert.deepEqual(captured, [token, second, "c".repeat(64)]);
});

test(`desktop: a late load failure cannot release a newer handoff's guard`, async () => {
  const first = deferred();
  const warnings: unknown[] = [];
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => {},
      focus: () => {},
      load: (url) => {
        handoff.navigated(url);
        return url.endsWith(token) ? first.promise : Promise.resolve();
      },
    }),
    warn: (error) => warnings.push(error),
  });
  assert.equal(handoff.receive(address), true);
  await settled();
  const finish = handoff.started(token);
  assert.ok(finish);
  finish();
  assert.equal(handoff.receive(address.replace(token, "b".repeat(64))), true);
  first.reject(navigationError(address));
  await settled();
  assert.equal(warnings.length, 1);
  assert.equal(handoff.receive(address.replace(token, "c".repeat(64))), false);
});

test(`desktop: a failed document reset releases the guard without retrying a received credential`, async () => {
  const warnings: unknown[] = [];
  let resets = 0;
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => {},
      focus: () => {},
      load: async (url) => {
        if (url === "about:blank" && resets++ === 0) throw navigationError(url);
        handoff.navigated(url);
      },
    }),
    warn: (error) => warnings.push(error),
  });
  assert.equal(handoff.receive(address), true);
  await settled();
  assert.equal(warnings.length, 1);
  assert.equal(handoff.receive(address), false);
  assert.equal(handoff.receive(address.replace(token, "b".repeat(64))), true);
  await settled();
  assert.equal(handoff.receive(address.replace(token, "c".repeat(64))), false);
});

test(`desktop: a handoff clears the window history only after its landing loads`, async () => {
  const events: string[] = [];
  const handoff = createHandoff({
    window: () => ({
      clearHistory: () => {
        events.push("clear");
      },
      focus: () => {},
      load: async (url) => {
        events.push(url.split("?")[0]);
      },
    }),
    warn: assert.fail,
  });
  assert.equal(handoff.receive(address), true);
  await settled();
  assert.deepEqual(events, ["about:blank", landing, "clear"]);
});
