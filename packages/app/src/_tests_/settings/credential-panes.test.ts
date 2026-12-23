import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, test } from "node:test";

import { createElement } from "react";

import type { ApiKey, OAuthLogin } from "../../api/types";
import { tabAt } from "../page-window";
import { answers } from "../resource-doubles";
import { draw } from "../server-render";
import { project } from "../viewer/stage-view-fixtures";

/**
 * The credential panes, rendered in Node with their reads answered: what each
 * row says, what a revoke asks, and which controls a reader is given. A modal
 * draws its content in place and the reader is signed in, through
 * `write-failure-doubles.ts`. The hooks belong to this file's own process.
 */
const doubles = new URL("../write-failure-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@firna/ui/modal")
      return { url: doubles, shortCircuit: true };
    const resolved = next(specifier, context);
    return context.parentURL !== doubles &&
      resolved.url.endsWith("/src/session/context.tsx")
      ? { url: doubles, shortCircuit: true }
      : resolved;
  },
});

afterEach(() => answers.clear());

/** One signed-in app, with each field the test sets. */
function login(over: Partial<OAuthLogin>): OAuthLogin {
  return {
    id: "01994f10-0000-7000-8000-0000000000b1",
    clientId: "mokly-cli",
    scopes: ["projects:read", "publications:read", "publish"],
    deviceLabel: "cal-macbook",
    lastUsedAt: null,
    current: false,
    ...over,
  };
}

/** One personal key, with each field the test sets. */
function key(over: Partial<ApiKey>): ApiKey {
  return {
    id: "01994f10-0000-7000-8000-0000000000a1",
    owner: { kind: "personal", userId: "01994f10-0000-7000-8000-000000000011" },
    name: "Status page",
    prefix: "mkc_c07f2a91",
    scopes: ["projects:read", "builds:read"],
    projectIds: null,
    expiresAt: null,
    createdAt: "2026-09-01T12:00:00Z",
    lastUsedAt: null,
    revokedAt: null,
    ...over,
  };
}

/** How often one text occurs in the markup. */
function count(html: string, text: string): number {
  return html.split(text).length - 1;
}

test("only the app's own sign-in is marked as this app", async () => {
  const { SignedInAppsPane } =
    await import("../../settings/panes/signed-in-apps-pane");
  answers.set("signed-in-apps", [
    login({}),
    login({
      id: "01994f10-0000-7000-8000-0000000000b2",
      clientId: "mokly-desktop",
      scopes: ["publish"],
      current: true,
    }),
  ]);
  const { html } = draw({ location: tabAt() }, createElement(SignedInAppsPane));
  assert.equal(count(html, "This app"), 1);
  assert.ok(html.indexOf("Mokly app") < html.indexOf("This app"));
  assert.equal(count(html, "cal-macbook"), 2);
  assert.ok(html.includes("Projects: read · Publications: read and publish"));
  assert.equal(count(html, "Not used yet"), 2);
});

/** One login of an outside app, which gave its own name. */
const outside = login({
  id: "01994f10-0000-7000-8000-0000000000b3",
  clientId: "https://capy.example.test/client.json",
  scopes: ["projects:read"],
  deviceLabel: null,
  name: "Capy",
  host: "capy.example.test",
  verified: false,
});

test("an outside app's row says where its access goes and marks an unchecked name", async () => {
  const { SignedInAppsPane } =
    await import("../../settings/panes/signed-in-apps-pane");
  answers.set("signed-in-apps", [
    outside,
    { ...outside, id: "2", name: "Cursor", host: null },
    { ...outside, id: "3", name: "Claude", host: "claude.ai", verified: true },
  ]);
  const { html } = draw({ location: tabAt() }, createElement(SignedInAppsPane));
  const [capy, cursor, claude] = html.split('class="fo-note"').slice(1);
  assert.ok(
    capy.includes("capy.example.test") && capy.includes("Not verified"),
  );
  assert.ok(
    cursor.includes("An app on a computer") && cursor.includes("Not verified"),
  );
  assert.ok(claude.includes("claude.ai") && !claude.includes("Not verified"));
});

test("revoking this app's own sign-in warns that it signs the reader out", async () => {
  const { RevokeLogin } =
    await import("../../settings/panes/signed-in-apps-revoke");
  const asked = (signedIn: OAuthLogin) =>
    draw(
      { location: tabAt() },
      createElement(RevokeLogin, {
        login: signedIn,
        name: "the app",
        onClose: () => undefined,
        onRevoked: () => undefined,
      }),
    );
  const own = asked(login({ clientId: "mokly-desktop", current: true }));
  assert.ok(own.html.includes("This signs you out of this app."));
  assert.deepEqual(
    own.buttons.map((button) => button.label),
    ["Revoke Mokly app", "Keep signed in"],
  );
  const other = asked(login({}));
  assert.ok(
    other.html.includes("It stops working until you sign it in again."),
  );
  assert.deepEqual(
    other.buttons.map((button) => button.label),
    ["Revoke Mokly CLI", "Keep signed in"],
  );
  const connected = asked(outside);
  assert.ok(
    connected.html.includes("It stops working until you connect it again."),
  );
  assert.deepEqual(
    connected.buttons.map((button) => button.label),
    ["Revoke Capy", "Keep signed in"],
  );
});

test("a personal key's row names the projects it is limited to", async () => {
  const { PersonalKeysPane } =
    await import("../../settings/panes/personal-keys-pane");
  answers.set("personal-keys", {
    keys: [
      key({ projectIds: ["p1"] }),
      key({ name: "Old script", revokedAt: "2026-10-01T12:00:00Z" }),
    ],
    projects: [{ value: "p1", label: "Website" }],
  });
  const { html } = draw({ location: tabAt() }, createElement(PersonalKeysPane));
  assert.ok(html.includes("mkc_c07f2a91…"));
  assert.ok(html.includes("Projects: read · Builds: read"));
  assert.ok(html.includes("Website only"));
  assert.ok(html.includes("Never expires · Not used yet"));
  // A revoked key no longer works, so it has left the list.
  assert.equal(count(html, "Old script"), 0);
});

/** The project keys pane, read by a project admin or by another reader. */
async function projectKeysPane(canAdmin: boolean) {
  const { ProjectKeysPane } =
    await import("../../settings/panes/project-keys-pane");
  return draw(
    { location: tabAt() },
    createElement(ProjectKeysPane, { project: { ...project, canAdmin } }),
  );
}

/** The project's key that CI publishes with. */
const ciKey = key({
  owner: { kind: "project", projectId: project.id },
  name: "GitHub Actions",
  scopes: ["publish"],
});

test("a member reads a project's keys with no Create key and no row menu", async () => {
  answers.set("project-keys:" + project.id, [ciKey]);
  const member = await projectKeysPane(false);
  assert.ok(member.html.includes("Active keys"));
  assert.ok(member.html.includes("GitHub Actions"));
  assert.ok(member.html.includes("Publications: publish"));
  assert.deepEqual(member.buttons, []);
  const admin = await projectKeysPane(true);
  assert.deepEqual(
    admin.buttons.map((button) => button.testID),
    ["new-key", "key-actions-" + ciKey.id],
  );
});

test("a member waits for a project's keys without the controls' placeholders", async () => {
  // No answer: the keys are still being read.
  assert.equal(
    count((await projectKeysPane(false)).html, "fo-wait-control"),
    0,
  );
  assert.equal(count((await projectKeysPane(true)).html, "fo-wait-control"), 2);
});

test("a project without a key tells a member who makes one", async () => {
  answers.set("project-keys:" + project.id, []);
  const member = await projectKeysPane(false);
  assert.ok(member.html.includes("No project API keys yet"));
  assert.ok(member.html.includes("Ask a project admin to create one."));
  assert.equal(count(member.html, "Create a project API key"), 0);
  assert.deepEqual(member.buttons, []);
  const admin = await projectKeysPane(true);
  assert.ok(admin.html.includes("Create a project API key"));
  assert.deepEqual(
    admin.buttons.map((button) => button.testID),
    ["new-key"],
  );
});
