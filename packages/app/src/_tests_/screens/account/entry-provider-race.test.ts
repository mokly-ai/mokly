import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";

import { githubFlowKeys } from "../../../navigation/github-flow";
import { googleFlowKey } from "../../../navigation/google-flow";

import {
  action,
  answering,
  entryPage,
  recordTab,
  refusal,
  toasts,
} from "./entry-page";
import type { Sent } from "./entry-page";

/*
 * Which press of a sign-in control decides where the tab goes and what the
 * toast says while a provider start is out: each start's answer is held
 * until the test releases it, in a fixed order. Expo Router resolves to the
 * press doubles; the hook belongs to this file's own test process.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context);
  },
});

/** Each provider's control, its start and the page its trip goes to. */
const providers = {
  github: {
    testID: "github-entry",
    start: "/v1/auth/github",
    trip: "https://github.com/login/oauth/authorize",
  },
  google: {
    testID: "google-entry",
    start: "/v1/auth/google",
    trip: "https://accounts.google.com/o/oauth2/v2/auth",
  },
} as const;
type Provider = keyof typeof providers;
const { github, google } = providers;
const states = { a: "a".repeat(64), b: "b".repeat(64), c: "c".repeat(64) };

beforeEach(() => sessionStorage.clear());

/** One start's answer, which waits until the test releases it. */
const held = () => Promise.withResolvers<Response>();

/** The API's answer to a start of `provider` that it accepted. */
function accepted(provider: Provider, state: string): Response {
  return Response.json({
    authorizeUrl: providers[provider].trip + "?state=" + state,
    state,
    codeVerifier: "f".repeat(64),
  });
}

/** The tab leaving for `provider` with the answer of `state`. */
const leaves = (provider: Provider, state: string) =>
  `leave ${providers[provider].trip}?state=${state}`;

/** What the page did, in order: each request, each trip and each stop. */
function story(sent: Sent[]): string[] {
  return sent.map(({ operation, body }) =>
    operation === "leave" ? "leave " + String(body) : operation,
  );
}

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
function press(control: Provider | HTMLElement): void {
  const pressed =
    typeof control === "string"
      ? screen.getByTestId(providers[control].testID)
      : control;
  pressed.focus();
  fireEvent.click(pressed);
}

/** What each provider control reads, and the ones that refuse a press. */
function controls() {
  const drawn = (provider: Provider) =>
    screen.getByTestId(providers[provider].testID);
  return {
    github: drawn("github").textContent,
    google: drawn("google").textContent,
    refusing: (["github", "google"] as const).filter(
      (provider) => drawn(provider).getAttribute("aria-disabled") === "true",
    ),
  };
}

/** The state of the flow record that the tab keeps under `key`. */
function recordState(key: string): string | undefined {
  const record = sessionStorage.getItem(key);
  return record === null
    ? undefined
    : (JSON.parse(record) as { state: string }).state;
}

const githubWaits = {
  github: "Connecting…",
  google: "Continue with Google",
  refusing: [],
};
const googleWaits = {
  github: "Continue with GitHub",
  google: "Connecting…",
  refusing: [],
};

/** GitHub, then Google before GitHub answers: GitHub rests, Google waits. */
async function pressBoth(): Promise<void> {
  press("github");
  await waitFor(() => assert.deepEqual(controls(), githubWaits));
  press("google");
  await waitFor(() => assert.deepEqual(controls(), googleWaits));
}

test("the later provider press decides the tab, whichever start answers first", async (t) => {
  const first = { github: held(), google: held() };
  const second = { github: held(), google: held() };
  const sent = answering(t, {
    [github.start]: [first.github.promise, second.github.promise],
    [google.start]: [first.google.promise, second.google.promise],
  });
  recordTab(sent);
  for (const [order, answers] of [
    ["GitHub answers first", first],
    ["Google answers first", second],
  ] as const) {
    sent.length = 0;
    sessionStorage.clear();
    const page = await entryPage("sign-in");
    await pressBoth();
    const releases = [
      () => release(answers.github, accepted("github", states.a)),
      () => release(answers.google, accepted("google", states.b)),
    ];
    if (order === "Google answers first") releases.reverse();
    for (const next of releases) await next();
    const expected = [github.start, google.start, leaves("google", states.b)];
    await waitFor(() => assert.deepEqual(story(sent), expected, order));
    await settle();
    assert.deepEqual(story(sent), expected, order);
    assert.equal(recordState(googleFlowKey), states.b, order);
    assert.equal(recordState(githubFlowKeys["sign-in"]), undefined, order);
    page.unmount();
  }
});

test("an earlier start's refusal says nothing, and the later start's refusal shows", async (t) => {
  const answers = { github: held(), google: held() };
  recordTab(
    answering(t, {
      [github.start]: [answers.github.promise],
      [google.start]: [answers.google.promise],
    }),
  );
  await entryPage("sign-in");
  await pressBoth();
  await release(answers.github, refusal("unavailable"));
  assert.deepEqual(toasts(), []);
  assert.deepEqual(controls(), googleWaits);
  await release(answers.google, refusal("rate-limited", 42));
  await waitFor(() =>
    assert.deepEqual(toasts(), [
      {
        role: "alert",
        text: "Google sign-in didn’t start" + "Try again in 42 seconds.",
      },
    ]),
  );
});

test("a later press stops an earlier trip that already left, before it sends its own start", async (t) => {
  const answers = { github: held(), google: held() };
  const sent = answering(t, {
    [github.start]: [answers.github.promise],
    [google.start]: [answers.google.promise],
  });
  recordTab(sent);
  await entryPage("sign-up");
  press("github");
  await release(answers.github, accepted("github", states.a));
  await waitFor(() =>
    assert.deepEqual(story(sent), [github.start, leaves("github", states.a)]),
  );
  assert.deepEqual(controls(), githubWaits);

  press("google");
  assert.deepEqual(story(sent).slice(2), ["stop"]);
  await waitFor(() =>
    assert.deepEqual(story(sent).slice(2), ["stop", google.start]),
  );
  assert.deepEqual(controls(), googleWaits);
  await release(answers.google, accepted("google", states.b));
  await waitFor(() =>
    assert.deepEqual(story(sent).slice(4), [leaves("google", states.b)]),
  );
});

test("Continue with email and Continue as the account call a provider start off", async (t) => {
  const account = "reviewer@example.com";
  const answers = { github: held(), google: held() };
  const sent = answering(
    t,
    {
      [github.start]: [answers.github.promise],
      [google.start]: [answers.google.promise],
      "/v1/auth/magic-links": [held().promise],
      "/v1/auth/preview": [held().promise],
    },
    account,
  );
  recordTab(sent);
  await entryPage("sign-in");
  await screen.findByRole("button", { name: "Continue as " + account });

  press("github");
  fireEvent.change(screen.getByRole("textbox", { name: "Email" }), {
    target: { value: "cal@example.com" },
  });
  press(action("Continue with email"));
  assert.equal(controls().github, "Continue with GitHub");
  await release(answers.github, accepted("github", states.a));

  press("google");
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "preview" },
  });
  press(action("Continue as " + account));
  assert.equal(controls().google, "Continue with Google");
  await release(answers.google, refusal("unavailable"));

  assert.deepEqual(toasts(), []);
  await waitFor(() =>
    assert.deepEqual(story(sent), [
      github.start,
      "/v1/auth/magic-links",
      google.start,
      "/v1/auth/preview",
    ]),
  );
  assert.equal(recordState(githubFlowKeys["sign-in"]), undefined);
});

test("a control pressed again after its start was called off answers for its new start only", async (t) => {
  const answers = { first: held(), google: held(), again: held() };
  const sent = answering(t, {
    [github.start]: [answers.first.promise, answers.again.promise],
    [google.start]: [answers.google.promise],
  });
  recordTab(sent);
  await entryPage("sign-in");
  await pressBoth();
  press("github");
  await waitFor(() => assert.deepEqual(controls(), githubWaits));

  await release(answers.first, refusal("unavailable"));
  assert.deepEqual(toasts(), []);
  assert.deepEqual(controls(), githubWaits);
  await release(answers.google, accepted("google", states.b));
  await release(answers.again, accepted("github", states.c));
  await waitFor(() =>
    assert.deepEqual(story(sent), [
      github.start,
      google.start,
      github.start,
      leaves("github", states.c),
    ]),
  );
  assert.equal(recordState(githubFlowKeys["sign-in"]), states.c);
  assert.equal(recordState(googleFlowKey), undefined);
});
