import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";

import {
  action,
  answering,
  entryPage,
  refusal,
  returnTo,
  spoken,
  toasts,
} from "./entry-page";

/*
 * What sign in and sign up say about Continue with GitHub and Continue with
 * Google: each start's wait on its own control, and each refused start or
 * closed way in in the app's one toast stack, never beside the control. Expo
 * Router resolves to the press doubles; the hook belongs to this file's own
 * test process.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "expo-router"
      ? { url: pressDoubles, shortCircuit: true }
      : next(specifier, context);
  },
});

/** Each provider's control, the operation its start runs and its titles. */
const providers = {
  github: {
    control: "Continue with GitHub",
    start: "/v1/auth/github",
    operation: "Connecting to GitHub",
    refused: "GitHub sign-in didn’t start",
    opensSoon: "GitHub sign-in opens soon",
  },
  google: {
    control: "Continue with Google",
    start: "/v1/auth/google",
    operation: "Connecting to Google",
    refused: "Google sign-in didn’t start",
    opensSoon: "Google sign-in opens soon",
  },
} as const;

/*
 * Every assertion compares plain values: Node's assertion message would
 * inspect a DOM node with its whole window.
 */

/** Press a control the way a reader does: it takes focus, then the press. */
function press(control: HTMLElement) {
  control.focus();
  fireEvent.click(control);
}

test("while a start runs, its own control is busy with its working word and its operation", async (t) => {
  const held = new Promise<Response>(() => undefined);
  const sent = answering(t, {
    [providers.github.start]: [held],
    [providers.google.start]: [held],
  });
  for (const provider of Object.values(providers)) {
    sent.length = 0;
    const page = await entryPage("sign-up");
    const control = action(provider.control);
    press(control);
    await waitFor(() => assert.equal(control.textContent, "Connecting…"));
    assert.equal(
      document.querySelector(".fo-pending-label")?.textContent,
      provider.operation + "…",
    );
    assert.deepEqual(sent, [{ operation: provider.start, body: { returnTo } }]);
    assert.deepEqual(toasts(), []);
    page.unmount();
  }
});

test("a refused start is an alert toast, and its control is back at rest with its label and its focus", async (t) => {
  // A start that gets no answer, as when the connection is lost.
  const lost = Promise.reject(new TypeError("Failed to fetch"));
  lost.catch(() => undefined);
  answering(t, {
    [providers.github.start]: [refusal("unavailable")],
    [providers.google.start]: [refusal("rate-limited", 42), lost],
  });
  const cases = [
    [providers.github, "Mokly is busy. Try again in a moment."],
    [providers.google, "Try again in 42 seconds."],
    [
      providers.google,
      "Can’t reach Mokly. Check your connection and try again.",
    ],
  ] as const;
  for (const [provider, cause] of cases) {
    const page = await entryPage("sign-in");
    const control = action(provider.control);
    press(control);
    await waitFor(() => assert.equal(toasts().length, 1));
    assert.deepEqual(toasts(), [
      { role: "alert", text: provider.refused + cause },
    ]);
    // Announced once, as an alert, and never as a polite status.
    await waitFor(() =>
      assert.deepEqual(spoken(), {
        assertive: provider.refused + ". " + cause,
        polite: "",
      }),
    );
    // The control is back at rest with its own label, and keeps the focus.
    assert.equal(control.textContent, provider.control);
    assert.ok(
      document.activeElement === control,
      "the control keeps the focus",
    );
    // Nothing is said beside the control: no cause, no way back, no Details.
    assert.equal(document.querySelectorAll('[role="alert"]').length, 1);
    assert.equal(document.querySelectorAll("details").length, 0);
    // The reader closes it from the keyboard too.
    const close = screen.getByRole("button", {
      name: "Dismiss " + provider.refused,
    });
    assert.equal(close.tabIndex, 0);
    fireEvent.click(close);
    assert.deepEqual(toasts(), []);
    page.unmount();
  }
});

test("a way in that is not open yet is a polite notice, and its control is back at rest", async (t) => {
  answering(t, {
    [providers.github.start]: [refusal("operation-unavailable")],
    [providers.google.start]: [refusal("operation-unavailable")],
  });
  for (const provider of Object.values(providers)) {
    const page = await entryPage("sign-up");
    const control = action(provider.control);
    press(control);
    await waitFor(() => assert.equal(toasts().length, 1));
    assert.deepEqual(toasts(), [
      {
        role: "status",
        text: provider.opensSoon + "Continue with your email address.",
      },
    ]);
    await waitFor(() =>
      assert.deepEqual(spoken(), {
        assertive: "",
        polite: provider.opensSoon + ". Continue with your email address.",
      }),
    );
    assert.equal(control.textContent, provider.control);
    assert.ok(
      document.activeElement === control,
      "the control keeps the focus",
    );
    page.unmount();
  }
});

test("a refusal stays until the reader closes it, and a notice closes after the stack's five seconds", async (t) => {
  answering(t, {
    [providers.github.start]: [refusal("operation-unavailable")],
    [providers.google.start]: [refusal("unavailable")],
  });
  await entryPage("sign-in");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const settle = () => act(async () => void (await setImmediate()));
  const wait = (ms: number) => act(() => t.mock.timers.tick(ms));
  const shown = () => toasts().map((toast) => toast.text);

  press(action(providers.github.control));
  await settle();
  const notice =
    providers.github.opensSoon + "Continue with your email address.";
  assert.deepEqual(shown(), [notice]);
  await wait(4_999);
  assert.deepEqual(shown(), [notice]);
  await wait(1);
  assert.deepEqual(shown(), []);

  press(action(providers.google.control));
  await settle();
  const alert =
    providers.google.refused + "Mokly is busy. Try again in a moment.";
  assert.deepEqual(shown(), [alert]);
  await wait(60_000);
  assert.deepEqual(shown(), [alert]);
});

test("a press of any sign-in control removes the earlier provider toast, so two never stack", async (t) => {
  const account = "reviewer@example.com";
  answering(
    t,
    {
      [providers.github.start]: [refusal("unavailable")],
      [providers.google.start]: [
        refusal("unavailable"),
        refusal("unavailable"),
      ],
      "/v1/auth/magic-links": [new Promise<Response>(() => undefined)],
      "/v1/auth/preview": [new Promise<Response>(() => undefined)],
    },
    account,
  );
  await entryPage("sign-in");
  await screen.findByRole("button", { name: "Continue as " + account });
  press(action(providers.github.control));
  await waitFor(() => assert.equal(toasts().length, 1));
  press(action(providers.google.control));
  await waitFor(() =>
    assert.deepEqual(
      toasts().map((toast) => toast.text),
      [providers.google.refused + "Mokly is busy. Try again in a moment."],
    ),
  );

  fireEvent.change(screen.getByRole("textbox", { name: "Email" }), {
    target: { value: "cal@example.com" },
  });
  press(action("Continue with email"));
  assert.deepEqual(toasts(), []);

  press(action(providers.google.control));
  await waitFor(() => assert.equal(toasts().length, 1));
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "preview" },
  });
  press(action("Continue as " + account));
  assert.deepEqual(toasts(), []);
});

test("leaving the screen removes the provider message of either kind", async (t) => {
  answering(t, {
    [providers.github.start]: [refusal("operation-unavailable")],
    [providers.google.start]: [refusal("unavailable")],
  });
  const cases = [
    [providers.github, "status"],
    [providers.google, "alert"],
  ] as const;
  for (const [provider, role] of cases) {
    const page = await entryPage("sign-in");
    press(action(provider.control));
    await waitFor(() =>
      assert.deepEqual(
        toasts().map((toast) => toast.role),
        [role],
      ),
    );
    page.leave();
    assert.deepEqual(toasts(), [], role);
    page.unmount();
  }
});

test("Continue with Google draws Google's own G, at 18px, untinted and unnamed", async (t) => {
  answering(t, {});
  await entryPage("sign-in");
  const images = [...action(providers.google.control).querySelectorAll("img")];
  assert.deepEqual(
    images.map((image) => [
      image.getAttribute("src"),
      image.getAttribute("alt"),
      image.getAttribute("width"),
      image.getAttribute("height"),
    ]),
    [["/folio/product/google-g.png", "", "18", "18"]],
  );
});
