import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import type { Configuration } from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { configurationRefreshMs } from "../../../data/configuration-refresh";
import type { EntryMode } from "../../../screens/account/entry-copy";
import { apiFailure } from "../../api-responses";
import {
  agentSchedule,
  configuration,
  olderConfiguration,
} from "../../data/agent-fixtures";
import { seen } from "../../press-doubles";

import { toasts } from "./entry-page";

/*
 * Sign up and sign in in a DOM while the operator closes new accounts. Sign
 * up says so in its form's place before the reader tries, and sign in keeps
 * its whole form: a person who has an account can always sign in. Expo
 * Router resolves to the press doubles.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context);
  },
});

const open = configuration({ google: true, signUps: true });
const closed = configuration({ google: true, signUps: false });

/** The reads and starts that these tests refuse, each with its reason. */
const refused = new Map<string, ApiReason>([
  ["/v1/session", "unauthenticated"],
  ["/v1/auth/google", "operation-unavailable"],
  ["/v1/auth/github", "unavailable"],
]);

/**
 * Answer the session read as signed out, each configuration read with the
 * next answer, a sign-in link as sent, a Google start as not open yet, and a
 * GitHub start as refused. Return the links sent.
 */
function answering(t: TestContext, ...answers: Configuration[]): Request[] {
  const links: Request[] = [];
  const middleware: Middleware = {
    onRequest({ request, schemaPath }) {
      const reason = refused.get(schemaPath);
      if (reason !== undefined) {
        const { status, body } = apiFailure(reason);
        return new Response(body, {
          status,
          headers: { "content-type": "application/json" },
        });
      }
      if (schemaPath === "/v1/auth/magic-links") {
        links.push(request);
        return Response.json(
          {
            requestId: "01994f10-0000-7000-8000-0000000000aa",
            resendAfter: "2026-12-22T17:00:00Z",
          },
          { status: 202 },
        );
      }
      const answer = answers.shift();
      if (!answer) throw new Error("[app/tests] one read too many");
      return Response.json(answer);
    },
  };
  api.use(middleware);
  t.after(() => api.eject(middleware));
  return links;
}

/** One page load of the entry screen of `mode` on a tab double. */
async function page(mode: EntryMode) {
  const { EntryScreen } = await import("../../../screens/account/entry-screen");
  const { SessionProvider } = await import("../../../session/context");
  const tab = agentSchedule();
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ToastProvider, {
        placement: "bottom-center",
        children: createElement(ConfigurationProvider, {
          schedule: { ...tab.schedule, now: () => 0 },
          children: createElement(
            SessionProvider,
            null,
            createElement(EntryScreen, { mode, returnTo: "/acme/website" }),
          ),
        }),
      }),
    }),
  );
  await act(async () => undefined);
  return tab;
}

/** What the panel draws now. */
function drawn() {
  return {
    title: document.querySelector("h1")?.textContent,
    notice: document.querySelector(".fo-notice")?.textContent ?? null,
    buttons: screen.queryAllByRole("button").map((b) => b.textContent),
    fields: screen.queryAllByRole("textbox").length,
    signIn: screen.queryByRole("link", { name: "Sign in" }) !== null,
  };
}

test("while new accounts are closed, sign up says so in the form's place before the reader tries, and keeps the way to sign in", async (t) => {
  answering(t, closed);
  await page("sign-up");
  await waitFor(() => assert.notEqual(drawn().notice, null));
  assert.deepEqual(drawn(), {
    title: "Create your account",
    notice: "New accounts are closed for now.",
    buttons: [],
    fields: 0,
    signIn: true,
  });
});

test("while new accounts are closed, sign in keeps its whole form and sends the sign-in link", async (t) => {
  const links = answering(t, closed);
  await page("sign-in");
  await screen.findByRole("textbox", { name: "Email" });
  assert.equal(drawn().notice, null);
  assert.deepEqual(drawn().buttons, [
    "Continue with GitHub",
    "Continue with Google",
    "Continue with email",
  ]);
  fireEvent.change(screen.getByRole("textbox", { name: "Email" }), {
    target: { value: "person@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue with email" }));
  await waitFor(() => assert.equal(links.length, 1));
  assert.deepEqual(await links[0]?.json(), {
    email: "person@example.com",
    returnTo: "/acme/website",
  });
  await waitFor(() => assert.equal(seen.pushed.length > 0, true));
});

test("an open sign-up page follows the switch when the tab reads the answer again, and the typed address stays", async (t) => {
  answering(t, open, closed, open);
  const tab = await page("sign-up");
  const field = await screen.findByRole("textbox", { name: "Email" });
  fireEvent.change(field, { target: { value: "new@example.com" } });

  await act(async () => tab.tick(configurationRefreshMs));
  await waitFor(() =>
    assert.equal(drawn().notice, "New accounts are closed for now."),
  );
  assert.equal(drawn().fields, 0);
  assert.deepEqual(drawn().buttons, []);

  await act(async () => tab.tick(configurationRefreshMs));
  const back = await screen.findByRole("textbox", { name: "Email" });
  assert.equal((back as HTMLInputElement).value, "new@example.com");
  assert.deepEqual(drawn().buttons, [
    "Continue with GitHub",
    "Continue with Google",
    "Continue with email",
  ]);
});

test("when the switch closes an open sign-up page, the provider message of either kind goes with the form, and the typed address stays", async (t) => {
  answering(t, open, closed, open, closed, open);
  const tab = await page("sign-up");
  const field = await screen.findByRole("textbox", { name: "Email" });
  fireEvent.change(field, { target: { value: "new@example.com" } });
  const cases = [
    ["Continue with Google", "status"],
    ["Continue with GitHub", "alert"],
  ] as const;
  for (const [control, role] of cases) {
    fireEvent.click(screen.getByRole("button", { name: control }));
    await waitFor(() =>
      assert.deepEqual(
        toasts().map((toast) => toast.role),
        [role],
      ),
    );
    await act(async () => tab.tick(configurationRefreshMs));
    await waitFor(() =>
      assert.equal(drawn().notice, "New accounts are closed for now."),
    );
    assert.deepEqual(toasts(), [], role);
    await act(async () => tab.tick(configurationRefreshMs));
    const back = await screen.findByRole("textbox", { name: "Email" });
    assert.equal((back as HTMLInputElement).value, "new@example.com", role);
  }
});

test("an answer from an older API, without the switch, keeps new accounts open", async (t) => {
  answering(t, olderConfiguration());
  await page("sign-up");
  await screen.findByRole("textbox", { name: "Email" });
  assert.equal(drawn().notice, null);
  assert.deepEqual(drawn().buttons, [
    "Continue with GitHub",
    "Continue with Google",
    "Continue with email",
  ]);
});
