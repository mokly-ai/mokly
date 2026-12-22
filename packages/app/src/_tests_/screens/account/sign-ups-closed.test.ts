import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { ApiError } from "../../../api/errors";
import { signInPath } from "../../../navigation/paths";
import { tabAt, withWindow } from "../../page-window";
import { seen } from "../../press-doubles";
import { draw } from "../../server-render";

/*
 * The landings of a sign-in that would make a new account while the operator
 * closes new accounts: the API refuses the exchange with `sign-ups-closed`,
 * and the landing says so, with Back to sign in as the one way on.
 */

const closed = new ApiError({
  code: "failed-precondition",
  reason: "sign-ups-closed",
  message: "New accounts are closed for now.",
  requestId: "01994f10-0000-7000-8000-0000000000dd",
  status: 400,
});

test("an email landing that the API refuses as sign-ups-closed says that new accounts are closed, with Back to sign in and no Details", async () => {
  const { EmailLanding } =
    await import("../../../screens/account/callback-screen");
  const page = { location: tabAt() };
  const { html, buttons } = draw(
    page,
    createElement(EmailLanding, { failure: { error: closed } }),
  );
  withWindow(page, () => {
    for (const button of buttons) button.onPress?.();
  });
  assert.deepEqual(
    {
      heading: /<h1>([^<]*)<\/h1>/.exec(html)?.[1],
      details: html.includes("<summary>Details</summary>"),
      actions: buttons.map((button) => button.label),
      pushed: [...seen.pushed].slice(-1),
    },
    {
      heading: "New accounts are closed for now",
      details: false,
      actions: ["Back to sign in"],
      pushed: [signInPath],
    },
  );
});

test("a GitHub sign-in that the API refuses as sign-ups-closed says that new accounts are closed, with Back to sign in", async () => {
  const { refused } =
    await import("../../../screens/account/github-callback-screen");
  assert.deepEqual(
    refused(
      {
        status: "valid",
        purpose: "sign-in",
        code: "code",
        state: "a".repeat(64),
        codeVerifier: "b".repeat(64),
      },
      closed,
    ),
    {
      title: "New accounts are closed for now",
      action: "Back to sign in",
      href: "/sign-in",
    },
  );
});
