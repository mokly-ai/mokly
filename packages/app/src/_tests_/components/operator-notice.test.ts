import "../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { assertSameElement } from "../../../../../tests/helpers/dom_assertions";
import { api } from "../../api/client";
import type { Configuration, OperatorNotice } from "../../api/types";
import { closedNoticeKey } from "../../data/closed-notice";
import { ConfigurationProvider } from "../../data/configuration-provider";
import { SessionProvider } from "../../session/context";
import { apiFailure } from "../api-responses";
import { configuration, olderConfiguration } from "../data/agent-fixtures";
import { signedIn } from "../session/signed-in-doubles";

// Expo Router cannot load outside its runtime, so the router resolves to the
// press doubles. The package Button stays the real one, so the test presses
// the drawn Close. The hook belongs to this file's own process.
const doubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

/*
 * The operator's notice bar under the app's root providers, with the API's
 * session and configuration answers: one bar for a signed-in person, Close
 * that keeps the notice's `id` in this browser, and a new `id` that shows
 * again. The text is plain text.
 */

function refusal(reason: Parameters<typeof apiFailure>[0]): Response {
  const { status, body } = apiFailure(reason);
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Answer the session read and the configuration read. */
function answering(
  t: TestContext,
  session: "signed-in" | "signed-out",
  answer: Configuration | "failed",
) {
  const middleware: Middleware = {
    onRequest({ schemaPath }) {
      if (schemaPath === "/v1/session")
        return session === "signed-in"
          ? Response.json(signedIn)
          : refusal("unauthenticated");
      if (schemaPath === "/v1/configuration")
        return answer === "failed"
          ? refusal("unavailable")
          : Response.json(answer);
      throw new Error(`[app/tests] the notice sent ${schemaPath}`);
    },
  };
  api.use(middleware);
  t.after(() => {
    api.eject(middleware);
    localStorage.removeItem(closedNoticeKey);
  });
}

/** One page load of the root providers around the bar. */
async function page() {
  const { OperatorNoticeBar } =
    await import("../../components/operator-notice");
  const view = render(
    createElement(
      ConfigurationProvider,
      null,
      createElement(SessionProvider, null, createElement(OperatorNoticeBar)),
    ),
  );
  await act(async () => undefined);
  await act(async () => undefined);
  return view;
}

const notice = (
  id: string,
  text = "Builds are slow today.",
  over: Partial<OperatorNotice> = {},
) =>
  configuration({
    notice: { id, text, color: "neutral", dismissible: true, ...over },
  });

/** A notice from an older API, which has neither a color nor `dismissible`. */
function olderNotice(): Configuration {
  const older: Partial<OperatorNotice> = { id: "slow", text: "Slow." };
  return configuration({ notice: older as OperatorNotice });
}

/** The bar as a reader finds it, or null. */
function bar() {
  const shown = document.querySelector(".fo-operator-notice");
  if (!shown) return null;
  return {
    role: shown.getAttribute("role"),
    text: shown.querySelector(".fo-operator-notice-text")?.textContent,
    glyph: shown.querySelector(".fo-operator-notice-glyph svg") !== null,
    close: screen.queryByRole("button", { name: "Close notice" }) !== null,
  };
}

test("a signed-in person sees the notice in one bar, with its glyph, its text and Close", async (t) => {
  answering(t, "signed-in", notice("slow"));
  await page();
  assert.deepEqual(bar(), {
    role: "status",
    text: "Builds are slow today.",
    glyph: true,
    close: true,
  });
});

test("no bar shows for a signed-out reader, for an answer without a notice, for an older answer, or after a failed read", async (t) => {
  const cases = {
    "a signed-out reader": ["signed-out", notice("slow")],
    "an answer without a notice": ["signed-in", configuration()],
    "an answer from an older API without the field": [
      "signed-in",
      olderConfiguration(),
    ],
    "a failed read": ["signed-in", "failed"],
  } as const;
  for (const [name, [session, answer]] of Object.entries(cases)) {
    await t.test(name, async (step) => {
      answering(step, session, answer);
      const view = await page();
      assert.equal(bar(), null);
      view.unmount();
    });
  }
});

test("the text is plain text, also markup, and a long text shows whole", async (t) => {
  const long = "<b>Builds</b> are slow today. ".repeat(9).slice(0, 280);
  answering(t, "signed-in", notice("markup", long));
  await page();
  assert.equal(bar()?.text, long);
  assertSameElement(document.querySelector(".fo-operator-notice b"), null);
});

test("Close hides the notice and keeps it closed in this browser until a notice with another id comes", async (t) => {
  let answer = notice("slow");
  const middleware: Middleware = {
    onRequest({ schemaPath }) {
      if (schemaPath === "/v1/session") return Response.json(signedIn);
      return Response.json(answer);
    },
  };
  api.use(middleware);
  t.after(() => {
    api.eject(middleware);
    localStorage.removeItem(closedNoticeKey);
  });

  const first = await page();
  assert.notEqual(bar(), null);
  assert.match(
    document.documentElement.style.getPropertyValue("--fo-notice-height"),
    /^\d+px$/,
    "the bar reports its height to the page beneath it",
  );
  fireEvent.click(screen.getByRole("button", { name: "Close notice" }));
  assert.equal(bar(), null);
  assert.equal(localStorage.getItem(closedNoticeKey), "slow");
  assert.equal(
    document.documentElement.style.getPropertyValue("--fo-notice-height"),
    "",
    "a closed bar takes no room",
  );
  first.unmount();

  const again = await page();
  assert.equal(bar(), null, "the closed notice stays closed on a new load");
  again.unmount();

  answer = notice("faster", "Builds are back to normal.");
  await page();
  assert.equal(bar()?.text, "Builds are back to normal.");
});

test("the bar carries the notice's color for its stylesheet, and an older notice has none", async (t) => {
  for (const [answer, expected] of [
    [notice("slow", "Slow.", { color: "red" }), "red"],
    [olderNotice(), null],
  ] as const)
    await t.test(String(expected), async (step) => {
      answering(step, "signed-in", answer);
      const view = await page();
      assert.equal(
        document
          .querySelector(".fo-operator-notice")
          ?.getAttribute("data-color"),
        expected,
      );
      assert.equal(bar()?.close, true);
      view.unmount();
    });
});

test("a notice that is not dismissible has no Close and shows where the reader closed it before", async (t) => {
  answering(
    t,
    "signed-in",
    notice("slow", "Builds are down.", { dismissible: false }),
  );
  localStorage.setItem(closedNoticeKey, "slow");
  await page();
  assert.deepEqual(bar(), {
    role: "status",
    text: "Builds are down.",
    glyph: true,
    close: false,
  });
});
