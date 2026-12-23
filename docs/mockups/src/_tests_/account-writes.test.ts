/**
 * The writes of the account family: sign in, sign up and Check your email send
 * a sign-in link, sign in and sign up connect GitHub or Google, sign in's password
 * section signs in the shared account, and the onboarding steps create a
 * workspace, create a project with the CLI, install the App, connect an
 * installation and, from each setup form's Upgrade, start Stripe's Checkout.
 * While a write runs, the pressed control carries the wait, as Write in
 * progress in `folio-chrome.md` defines. The form inserts nothing. Before the
 * reader types, a control that sends typed text waits disabled.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { onboarding, previewPassword } from "../fixtures/product-states";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import {
  actions,
  busyActions,
  controlStates,
  drawnPage,
  pendingLabels,
} from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

const viewports: readonly Viewport[] = ["desktop", "mobile"];

/**
 * Each write: its page at rest and while it runs, the control that sends it
 * with the working word it then shows, what screen readers hear, and what the
 * reader typed, which stays.
 */
const writes = [
  {
    resting: "app/account/sign-in",
    running: "app/account/sign-in/loading",
    control: "Continue with email",
    working: "Sending…",
    heard: "Sending sign-in link…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/sign-up",
    running: "app/account/sign-up/loading",
    control: "Continue with email",
    working: "Sending…",
    heard: "Sending sign-in link…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/sign-in",
    running: "app/account/sign-in/github-connecting",
    control: "Continue with GitHub",
    working: "Connecting…",
    heard: "Connecting to GitHub…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/sign-up",
    running: "app/account/sign-up/github-connecting",
    control: "Continue with GitHub",
    working: "Connecting…",
    heard: "Connecting to GitHub…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/sign-in",
    running: "app/account/sign-in/google-connecting",
    control: "Continue with Google",
    working: "Connecting…",
    heard: "Connecting to Google…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/sign-up",
    running: "app/account/sign-up/google-connecting",
    control: "Continue with Google",
    working: "Connecting…",
    heard: "Connecting to Google…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/sign-in/preview-password",
    running: "app/account/sign-in/preview-password/signing-in",
    control: "Continue as preview@mokly.ai",
    working: "Signing in…",
    heard: "Signing you in…",
    typed: [onboarding.email, previewPassword.typed],
  },
  {
    resting: "app/account/magic-link",
    running: "app/account/magic-link/loading",
    control: "Resend link",
    working: "Sending…",
    heard: "Sending sign-in link…",
    typed: [onboarding.email],
  },
  {
    resting: "app/account/create-workspace",
    running: "app/account/create-workspace/creating",
    control: "Create workspace",
    working: "Creating…",
    heard: "Creating workspace…",
    typed: [onboarding.workspace, onboarding.workspaceSlug],
  },
  {
    resting: "app/account/choose-repository",
    running: "app/account/choose-repository/creating",
    control: "Create project",
    working: "Creating…",
    heard: "Creating project…",
    typed: [onboarding.configPaths[0], onboarding.projectSlug],
  },
  {
    resting: "app/account/choose-repository/cli",
    running: "app/account/choose-repository/cli/loading",
    control: "Create project",
    working: "Creating…",
    heard: "Creating project…",
    typed: [onboarding.cliRepository, onboarding.cliProjectSlug],
  },
  {
    resting: "app/account/install-app",
    running: "app/account/install-app/installing",
    control: "Install on GitHub",
    working: "Installing…",
    heard: "Installing the Mokly app…",
    typed: [],
  },
  {
    resting: "app/account/install-app/connect",
    running: "app/account/install-app/connect/connecting",
    control: "Continue on GitHub",
    working: "Connecting…",
    heard: "Connecting a GitHub account…",
    typed: [onboarding.workspace],
  },
  {
    resting: "app/account/choose-repository/private",
    running: "app/account/choose-repository/private/opening",
    control: "Upgrade",
    working: "Opening…",
    heard: "Opening checkout…",
    typed: [onboarding.config, onboarding.projectSlug],
  },
  {
    resting: "app/account/choose-repository/cli/private",
    running: "app/account/choose-repository/cli/private/opening",
    control: "Upgrade",
    working: "Opening…",
    heard: "Opening checkout…",
    typed: [onboarding.cliRepository, onboarding.cliProjectSlug],
  },
] as const;

/** Every link on the page, as its text and where it leads. */
function pageLinks(page: DrawnPage): [string, string][] {
  return elements(page.main, (element) => element.tagName === "a").map(
    (link) => [
      label(link),
      attribute(link, "data-mokly-link") ?? attribute(link, "href") ?? "",
    ],
  );
}

test("an account write keeps its form and holds only the pressed control busy", () => {
  for (const viewport of viewports)
    for (const write of writes) {
      const where = write.running + " " + viewport;
      const canonical = drawnPage(write.resting, viewport);
      const sending = drawnPage(write.running, viewport);
      // The same controls in the same order: only the pressed one changed,
      // and it shows its working word.
      assert.deepEqual(
        actions(sending),
        actions(canonical).map(([tone, name]) => [
          tone,
          name === write.control ? write.working : name,
        ]),
        where,
      );
      assert.deepEqual(busyActions(sending), [write.working], where);
      assert.deepEqual(busyActions(canonical), [], where);
      // The control already says it on screen, so the operation is heard only.
      assert.deepEqual(
        pendingLabels(sending),
        [[write.heard, "screen-reader-only"]],
        where,
      );
      // Nothing is inserted beside the control.
      assert.deepEqual(byClass(sending.main, "fo-pending"), [], where);
      assert.deepEqual(byClass(sending.main, "fo-wait"), [], where);
      // What the reader typed, the line under the title and the line under
      // the panel stay where they were, and so does every way on but the
      // pressed control, which leads nowhere while it works.
      for (const value of write.typed)
        assert.ok(sending.html.includes(value), where + " " + value);
      for (const line of ["fo-account-detail", "fo-account-switch"])
        assert.deepEqual(
          byClass(sending.main, line).map(label),
          byClass(canonical.main, line).map(label),
          where + " " + line,
        );
      assert.deepEqual(
        pageLinks(sending),
        pageLinks(canonical).filter(([name]) => name !== write.control),
        where,
      );
    }
});

test("before the reader types, sign in's email and password actions wait disabled", () => {
  for (const viewport of viewports) {
    const where = "app/account/sign-in/preview-password/empty " + viewport;
    const [form] = byClass(
      drawnPage("app/account/sign-in/preview-password/empty", viewport).main,
      "fo-account-form",
    );
    assert.ok(form, where);
    assert.deepEqual(
      elements(form, (element) => element.tagName === "input").map((input) => [
        attribute(input, "type"),
        attribute(input, "value"),
      ]),
      [
        ["email", ""],
        ["password", ""],
      ],
      where,
    );
    // Neither field holds text to send, so each control that sends it waits
    // disabled, while Continue with GitHub and Google need nothing typed.
    assert.deepEqual(
      controlStates(form),
      [
        ["Continue with GitHub", false],
        ["Continue with Google", false],
        ["Continue with email", true],
        ["Continue as preview@mokly.ai", true],
      ],
      where,
    );
  }
});
