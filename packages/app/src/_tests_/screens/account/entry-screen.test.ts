import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import type { Configuration } from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import type { EntryMode } from "../../../screens/account/entry-copy";
import { apiFailure } from "../../api-responses";

/*
 * Sign in and sign up in a DOM, under the toast stack, the configuration
 * provider and the session that the app's root mounts, with the API's answers: a server render
 * never settles the provider's read. The API client's middleware answers the
 * session read as signed out and each configuration read with the next answer
 * that the test gives, which can be held. A read starts as its surface mounts,
 * so the record holds it as soon as the mount returns. Expo Router resolves to
 * the press doubles; the hook belongs to this file's own test process.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context);
  },
});

/** The shared account one deployment's configuration answer names. */
const account = "reviewer@example.com";

/** The password section's control, named for that account. */
const continueAs = "Continue as " + account;

/** The configuration answer, with the shared account or without one. */
function configuration(
  previewPassword: Configuration["previewPassword"],
): Response {
  const answer: Configuration = {
    github: true,
    google: false,
    billing: false,
    agentLogins: false,
    branchSandboxes: false,
    previewPassword,
    signUps: true,
    agentMessages: true,
    notice: null,
  };
  return Response.json(answer);
}

/** The API's refusal for one reason. */
function refusal(reason: ApiReason): Response {
  const { status, body } = apiFailure(reason);
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Answer the page's reads: the session read as signed out, and each
 * configuration read with the next of `answers`. Return the configuration
 * reads, in order.
 */
function answering(
  t: TestContext,
  ...answers: (Response | Promise<Response>)[]
): Request[] {
  const reads: Request[] = [];
  const middleware: Middleware = {
    onRequest({ request, schemaPath }) {
      if (schemaPath === "/v1/session") return refusal("unauthenticated");
      if (schemaPath !== "/v1/configuration")
        throw new Error(`[app/tests] the entry sent ${schemaPath}`);
      reads.push(request);
      const answer = answers.shift();
      if (answer === undefined)
        throw new Error("[app/tests] the entry read the answer once too often");
      return answer;
    },
  };
  api.use(middleware);
  t.after(() => api.eject(middleware));
  return reads;
}

/**
 * One page load: the app's root around the entry screen of `first`. `show`
 * moves the page to the entry screen of a mode, as the switch under the panel
 * does, so that screen mounts under the same root and its one answer.
 */
async function page(first: EntryMode) {
  const { EntryScreen } = await import("../../../screens/account/entry-screen");
  const { SessionProvider } = await import("../../../session/context");
  const tree = (mode: EntryMode) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ToastProvider, {
        placement: "bottom-center",
        children: createElement(
          ConfigurationProvider,
          null,
          createElement(
            SessionProvider,
            null,
            createElement(EntryScreen, {
              key: mode,
              mode,
              returnTo: "/acme/website",
            }),
          ),
        ),
      }),
    });
  const view = render(tree(first));
  return {
    show: (mode: EntryMode) => view.rerender(tree(mode)),
    unmount: () => view.unmount(),
  };
}

/** What the entry screen draws now. */
function drawn() {
  return {
    labels: screen
      .getAllByRole("button")
      .map((button) => button.textContent ?? ""),
    waits: document.querySelector('[aria-busy="true"]') !== null,
    password: document.querySelector('input[type="password"]'),
    rules: document.querySelectorAll(".or-divider").length,
  };
}

/** The three actions of every browser entry, without the password section. */
const browserActions = [
  "Continue with GitHub",
  "Continue with Google",
  "Continue with email",
];

/** Wait until the entry screen no longer waits. */
async function settled(): Promise<void> {
  await waitFor(() => assert.equal(drawn().waits, false), { timeout: 10_000 });
}

/** Wait until the password section shows. */
async function sectionShows(): Promise<void> {
  await screen.findByRole("button", { name: continueAs }, { timeout: 10_000 });
}

test("sign in draws the password section where the configuration answer names an account, and sign up never draws it", async (t) => {
  const reads = answering(t, configuration({ account }));
  const named = await page("sign-in");
  await sectionShows();
  const signIn = drawn();
  assert.deepEqual(
    { labels: signIn.labels, waits: signIn.waits, rules: signIn.rules },
    { labels: [...browserActions, continueAs], waits: false, rules: 2 },
  );
  // Masked, filled by a password manager, and never rewritten by the keyboard.
  const field = signIn.password;
  assert.deepEqual(
    ["autocomplete", "autocapitalize", "autocorrect", "spellcheck"].map(
      (name) => field?.getAttribute(name),
    ),
    ["current-password", "none", "off", "false"],
  );
  const label = field?.getAttribute("aria-labelledby") ?? "";
  assert.equal(document.getElementById(label)?.textContent, "Password");

  // Sign up never draws it, also where the page's answer names an account.
  named.show("sign-up");
  const signUp = drawn();
  assert.deepEqual(
    { labels: signUp.labels, password: signUp.password, rules: signUp.rules },
    { labels: browserActions, password: null, rules: 1 },
  );
  assert.equal(reads.length, 1);
});

test("an answer that names no account, and a failed read, draw email, GitHub and Google sign-in only", async (t) => {
  const answers = {
    "no account": configuration(null),
    "failed read": refusal("unavailable"),
  };
  const reads = answering(t, ...Object.values(answers));
  for (const name of Object.keys(answers)) {
    const shown = await page("sign-in");
    await settled();
    const signIn = drawn();
    assert.deepEqual(
      { labels: signIn.labels, password: signIn.password, rules: signIn.rules },
      { labels: browserActions, password: null, rules: 1 },
      name,
    );
    shown.unmount();
  }
  // One read for each page load, which sign in takes from the app's root.
  assert.equal(reads.length, 2);
});

test("while the configuration answer is read, sign in waits in its form without the section, and sign up waits for nothing", async (t) => {
  const held = Promise.withResolvers<Response>();
  const reads = answering(t, held.promise);
  const reading = await page("sign-up");
  assert.deepEqual(
    { labels: drawn().labels, waits: drawn().waits },
    { labels: browserActions, waits: false },
  );

  reading.show("sign-in");
  const signIn = drawn();
  assert.deepEqual(
    { labels: signIn.labels, waits: signIn.waits, password: signIn.password },
    { labels: browserActions, waits: true, password: null },
  );
  await act(async () => held.resolve(configuration({ account })));
  await sectionShows();
  assert.equal(drawn().waits, false);
  assert.equal(reads.length, 1);
});

test("after a failed read, sign in that mounts later reads the answer again and waits for it, then draws the section, while sign up reads nothing", async (t) => {
  const held = Promise.withResolvers<Response>();
  const reads = answering(t, refusal("unavailable"), held.promise);
  const failed = await page("sign-in");
  await settled();
  assertSameElement(drawn().password, null);

  failed.show("sign-up");
  assert.equal(reads.length, 1, "sign up reads nothing again");

  failed.show("sign-in");
  assert.equal(reads.length, 2, "sign in reads the answer again");
  const signIn = drawn();
  assert.deepEqual(
    { labels: signIn.labels, waits: signIn.waits, password: signIn.password },
    { labels: browserActions, waits: true, password: null },
  );
  await act(async () => held.resolve(configuration({ account })));
  await sectionShows();
  assert.deepEqual(
    { labels: drawn().labels, waits: drawn().waits },
    { labels: [...browserActions, continueAs], waits: false },
  );
});
