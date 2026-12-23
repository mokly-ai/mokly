import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";

import { SIGNED_IN_KEY } from "../../../session/signed-in-flag";
import { forget, seen } from "../../press-doubles";
import { session } from "../../session/fixture";

import {
  action,
  answering,
  entryPage,
  recordTab,
  refusal,
  returnTo,
  toasts,
} from "./entry-page";
import type { Sent } from "./entry-page";

/*
 * What happens to an email link or a password sign-in that the API accepted
 * after a newer press of Continue with Google: the newer press decides, and
 * the earlier success waits until that press ends. Each answer is held until
 * the test releases it, in a fixed order. Expo Router resolves to the press
 * doubles, which record each route change; the hook belongs to this file's
 * own test process.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context);
  },
});

const account = "reviewer@example.com";
const googleStart = "/v1/auth/google";
const googleTrip = "https://accounts.google.com/o/oauth2/v2/auth";
const state = "b".repeat(64);

/**
 * Each earlier control: its test ID and resting label, how the reader fills
 * it in and presses it, its request, the API's acceptance, and the route
 * change that acceptance makes.
 */
const earlier = {
  email: {
    testID: "email-entry",
    label: "Continue with email",
    fill: () =>
      fireEvent.change(screen.getByRole("textbox", { name: "Email" }), {
        target: { value: "cal@example.com" },
      }),
    operation: "/v1/auth/magic-links",
    accepted: () =>
      Response.json(
        {
          requestId: "01994f10-0000-7000-8000-0000000000aa",
          resendAfter: "2026-12-22T17:00:00Z",
        },
        { status: 202 },
      ),
    opens: {
      pushed: [
        "/auth/email?email=cal%40example.com&returnTo=%2Facme%2Fwebsite",
      ],
      replaced: [],
    },
  },
  password: {
    testID: "password-entry",
    label: "Continue as " + account,
    fill: () =>
      fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "preview" },
      }),
    operation: "/v1/auth/preview",
    accepted: () => Response.json({ session: session(false), returnTo }),
    opens: { pushed: [], replaced: [returnTo] },
  },
} as const;
type Earlier = keyof typeof earlier;

/** The newer Google start's two endings: it leaves, or it does not start. */
const newer = {
  accepted: () =>
    Response.json({
      authorizeUrl: googleTrip + "?state=" + state,
      state,
      codeVerifier: "f".repeat(64),
    }),
  refused: () => refusal("operation-unavailable"),
} as const;
type Newer = keyof typeof newer;

const orders = ["the earlier answer first", "Google's answer first"] as const;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  forget();
});

/** One answer, which waits until the test releases it. */
const held = () => Promise.withResolvers<Response>();

/** Let the screen take every answer that has arrived. */
const settle = () => act(async () => void (await setImmediate()));

/** Release one held answer, and let the screen take it. */
async function release(
  answer: PromiseWithResolvers<Response>,
  response: Response,
): Promise<void> {
  answer.resolve(response);
  await settle();
}

/** Press a control the way a reader does: it takes focus, then the press. */
function press(control: HTMLElement): void {
  control.focus();
  fireEvent.click(control);
}

/** What each control reads now: the earlier control and Continue with Google. */
function labels(control: Earlier) {
  return {
    earlier: screen.getByTestId(earlier[control].testID).textContent,
    google: screen.getByTestId("google-entry").textContent,
  };
}

/** Each route change that the screen made, and whether the tab is signed in. */
function routes() {
  return {
    pushed: [...seen.pushed],
    replaced: [...seen.replaced],
    signedIn: localStorage.getItem(SIGNED_IN_KEY) !== null,
  };
}

/** What the page sent, in order: each request and each trip. */
function story(sent: Sent[]): string[] {
  return sent.map(({ operation, body }) =>
    operation === "leave" ? "leave " + String(body) : operation,
  );
}

for (const control of ["email", "password"] as const) {
  for (const ending of ["accepted", "refused"] as const satisfies Newer[]) {
    const name =
      ending === "accepted"
        ? `${control}, then Google: an accepted Google start leaves, and the held ${control} success changes nothing, in both answer orders`
        : `${control}, then Google: a refused Google start opens the held ${control} page, and its message goes with the controls, in both answer orders`;
    test(name, async (t) => {
      const { operation, label, fill, accepted, opens } = earlier[control];
      const answers = orders.map(() => ({ earlier: held(), google: held() }));
      const sent = answering(
        t,
        {
          [operation]: answers.map((answer) => answer.earlier.promise),
          [googleStart]: answers.map((answer) => answer.google.promise),
        },
        account,
      );
      recordTab(sent);
      for (const [index, order] of orders.entries()) {
        const answer = answers[index]!;
        sent.length = 0;
        forget();
        localStorage.clear();
        const page = await entryPage("sign-in");
        await screen.findByRole("button", { name: earlier.password.label });
        fill();
        press(action(label));
        press(screen.getByTestId("google-entry"));
        await waitFor(() =>
          assert.deepEqual(
            labels(control),
            { earlier: label, google: "Connecting…" },
            order,
          ),
        );

        const releases = [
          () => release(answer.earlier, accepted()),
          () => release(answer.google, newer[ending]()),
        ];
        if (order === orders[1]) releases.reverse();
        for (const next of releases) await next();

        const left = ending === "accepted";
        await waitFor(() =>
          assert.deepEqual(
            story(sent),
            [
              operation,
              googleStart,
              ...(left ? [`leave ${googleTrip}?state=${state}`] : []),
            ],
            order,
          ),
        );
        await settle();
        assert.deepEqual(
          routes(),
          left
            ? { pushed: [], replaced: [], signedIn: control === "password" }
            : { ...opens, signedIn: control === "password" },
          order,
        );
        assert.equal(labels(control).earlier, label, order);
        // The entry screen goes, as when the app's root draws the opened page.
        page.leave();
        assert.deepEqual(toasts(), [], order);
        page.unmount();
      }
    });
  }
}

test("a Google trip that left drops the email page, also when a later press ends without leaving, in both answer orders", async (t) => {
  const answers = orders.map(() => ({
    email: held(),
    google: held(),
    github: held(),
  }));
  const sent = answering(t, {
    [earlier.email.operation]: answers.map((answer) => answer.email.promise),
    [googleStart]: answers.map((answer) => answer.google.promise),
    "/v1/auth/github": answers.map((answer) => answer.github.promise),
  });
  recordTab(sent);
  for (const [index, order] of orders.entries()) {
    const answer = answers[index]!;
    sent.length = 0;
    forget();
    const page = await entryPage("sign-in");
    earlier.email.fill();
    press(action(earlier.email.label));
    press(screen.getByTestId("google-entry"));
    const releases = [
      () => release(answer.email, earlier.email.accepted()),
      () => release(answer.google, newer.accepted()),
    ];
    if (order === orders[1]) releases.reverse();
    for (const next of releases) await next();
    press(screen.getByTestId("github-entry"));
    await release(answer.github, refusal("operation-unavailable"));
    await waitFor(() => assert.equal(toasts().length, 1, order));
    assert.deepEqual(
      story(sent),
      [
        earlier.email.operation,
        googleStart,
        `leave ${googleTrip}?state=${state}`,
        "stop",
        "/v1/auth/github",
      ],
      order,
    );
    assert.deepEqual(
      routes(),
      { pushed: [], replaced: [], signedIn: false },
      order,
    );
    page.unmount();
  }
});
