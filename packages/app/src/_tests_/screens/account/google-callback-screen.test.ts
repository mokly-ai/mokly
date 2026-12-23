import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createElement } from "react";

import {
  callbackLandings,
  captureCallbackInput,
} from "../../../navigation/callback-input";
import { githubFlowKeys } from "../../../navigation/github-flow";
import {
  googleFlowKey,
  storeGoogleFlow,
} from "../../../navigation/google-flow";
import { signInPath } from "../../../navigation/paths";

import { observed } from "./desktop-callback-doubles";
import {
  api,
  issued,
  localFailures,
  refusal,
  refusals,
  requestId,
  state,
  tabOrigin,
  valid,
  verifier,
} from "./google-callback-fixture";

const router = new URL("./desktop-callback-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router") return { url: router, shortCircuit: true };
    return next(specifier, context);
  },
});

const landing = tabOrigin + callbackLandings["google-callback"].route;
const callback = "/v1/auth/google/callback";
const githubRecord = JSON.stringify({
  state: "c".repeat(64),
  codeVerifier: "d".repeat(64),
});

beforeEach(() => {
  api.reset();
  observed.replaced.length = 0;
  observed.pushed.length = 0;
  sessionStorage.clear();
  sessionStorage.setItem(githubFlowKeys["sign-in"], githubRecord);
});

/** Leave for Google as the entry screen does, keeping the tab's record. */
function startedFlow(): void {
  assert.equal(
    storeGoogleFlow({
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      state,
      codeVerifier: verifier,
    }),
    true,
  );
}

/** Load the landing's document with `query`, and draw the application. */
async function arrive(query: string): Promise<void> {
  window.location.href = landing + (query ? "?" + query : "");
  captureCallbackInput();
  const { GoogleCallbackScreen } =
    await import("../../../screens/account/google-callback-screen");
  const { SessionProvider } = await import("../../../session/context");
  await act(async () => {
    render(
      createElement(SharedUiThemeProvider, {
        theme: paletteUiTheme("light"),
        children: createElement(
          SessionProvider,
          null,
          createElement(GoogleCallbackScreen),
        ),
      }),
    );
  });
}

/** Wait until the landing's heading reads `title`. */
async function titled(title: string): Promise<void> {
  await waitFor(() =>
    assert.equal(screen.getByRole("heading", { level: 1 }).textContent, title),
  );
}

/**
 * The failure the landing draws: its hidden announcement, the line under the
 * title, Details and actions.
 */
function failure() {
  const alert = screen.getByRole("alert");
  const details = alert.querySelector("details");
  return {
    announced: alert.querySelector(".fo-sr-only")?.textContent,
    line: alert.querySelector(".fo-state-detail")?.textContent,
    // Everything the alert says outside its action and Details.
    said: [...alert.children]
      .filter((part) => !part.matches("details, .fo-state-action"))
      .map((part) => part.textContent)
      .join(""),
    stateTitles: alert.querySelectorAll("h2").length,
    details: details
      ? {
          open: details.open,
          reference: details.querySelector("code")?.textContent,
        }
      : undefined,
    actions: within(screen.getByRole("main"))
      .getAllByRole("button")
      .map((action) => action.textContent),
  };
}

test("a Google return waits, posts its code once without a CSRF token and lands on the destination", async () => {
  const destination = "/new?selection=one%26two&tag=a&tag=b";
  const answered = Promise.withResolvers<Response>();
  api.callback = () => answered.promise;
  startedFlow();
  await arrive(valid);

  await waitFor(() => assert.equal(api.to(callback).length, 1));
  assert.equal(
    screen.getByRole("heading", { level: 1 }).textContent,
    "Google sign-in",
  );
  assert.equal(
    screen.getByRole("main").querySelector('[aria-busy="true"]')?.textContent,
    "Signing you in…",
  );
  await act(async () => answered.resolve(await issued(destination)()));
  await waitFor(() => assert.deepEqual(observed.replaced, [destination]));
  const posts = api.to(callback);
  assert.deepEqual(
    posts.map(({ method, csrfToken, body, address }) => ({
      method,
      csrfToken,
      body,
      address,
    })),
    [
      {
        method: "POST",
        csrfToken: null,
        body: { code: "provider-code", state, codeVerifier: verifier },
        address: landing,
      },
    ],
  );
  // The callback waited for the session read, and the adopted session's
  // renders sent no second callback.
  assert.equal(api.received[0].path, "/v1/session");
  await act(async () => {});
  assert.equal(api.to(callback).length, 1);
  assert.equal(sessionStorage.getItem(googleFlowKey), null);
  assert.equal(sessionStorage.getItem(githubFlowKeys["sign-in"]), githubRecord);
});

test("the returned destination goes through the shared validator", async () => {
  api.callback = issued("https://elsewhere.example/steal");
  startedFlow();
  await arrive(valid);
  await waitFor(() => assert.deepEqual(observed.replaced, ["/dashboard"]));
});

test("a failed session read waits in memory, and Try again reads it again without a callback", async () => {
  api.sessions = [refusal("internal-error"), refusal("internal-error")];
  startedFlow();
  await arrive(valid);

  await titled("Mokly couldn’t load");
  assert.deepEqual(failure(), {
    announced: "Mokly couldn’t load",
    line: undefined,
    said: "Mokly couldn’t load",
    stateTitles: 0,
    details: { open: false, reference: requestId },
    actions: ["Try again"],
  });
  assert.equal(sessionStorage.getItem(googleFlowKey), null);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => assert.equal(api.to("/v1/session").length, 2));
  await titled("Mokly couldn’t load");
  assert.equal(api.to(callback).length, 0);

  // The third read answers, and the attempt kept in memory completes.
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => assert.deepEqual(observed.replaced, ["/dashboard"]));
  assert.equal(api.to("/v1/session").length, 3);
  assert.equal(api.to(callback).length, 1);
});

test("a reload of the landing has no input, so it sends no callback", async () => {
  startedFlow();
  await arrive(valid);
  await waitFor(() => assert.deepEqual(observed.replaced, ["/dashboard"]));

  await act(async () => {
    const { cleanup } = await import("@testing-library/react");
    cleanup();
  });
  startedFlow();
  await arrive("");
  await titled("Google sign-in didn’t finish");
  assert.equal(api.to(callback).length, 1);
  // The landing consumed the record that the new trip left.
  assert.equal(sessionStorage.getItem(googleFlowKey), null);
});

test("a local invalid flow or a provider refusal sends nothing and says Google sign-in didn’t finish", async () => {
  for (const { row, query, record } of localFailures) {
    const { cleanup } = await import("@testing-library/react");
    cleanup();
    observed.pushed.length = 0;
    if (record) startedFlow();
    await arrive(query);
    await titled("Google sign-in didn’t finish");
    assert.deepEqual(
      failure(),
      {
        announced: "Google sign-in didn’t finish",
        line: undefined,
        said: "Google sign-in didn’t finish",
        stateTitles: 0,
        details: undefined,
        actions: ["Back to sign in"],
      },
      row,
    );
    assert.equal(window.location.search, "", row);
    assert.equal(sessionStorage.getItem(googleFlowKey), null, row);
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    assert.deepEqual(observed.pushed, [signInPath], row);
  }
  assert.equal(api.to(callback).length, 0);
});

for (const { reason, answer, title, line, action } of refusals) {
  test(`a callback refused with ${reason} says ${title} and goes back to sign in`, async () => {
    api.callback = answer;
    startedFlow();
    await arrive(valid);

    await titled(title);
    // The heading holds the title. The alert says the line where there is
    // one, and the title otherwise.
    assert.deepEqual(failure(), {
      announced: line === undefined ? title : undefined,
      line,
      said: line ?? title,
      stateTitles: 0,
      details: { open: false, reference: requestId },
      actions: [action],
    });

    assert.equal(api.to(callback).length, 1);
    assert.deepEqual(observed.replaced, []);
    fireEvent.click(screen.getByRole("button", { name: action }));
    assert.deepEqual(observed.pushed, [signInPath]);
  });
}
