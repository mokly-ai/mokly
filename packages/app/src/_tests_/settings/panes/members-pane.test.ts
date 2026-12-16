import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, test } from "node:test";

import { createElement } from "react";

import type { Member, User, Workspace } from "../../../api/types";
import { tabAt } from "../../page-window";
import { answers } from "../../resource-doubles";
import { draw, until } from "../../server-render";

/**
 * The Members pane, rendered in Node with its read answered: the one list, the
 * rows that carry a menu, the entries each menu offers, and the questions its
 * modals ask. A modal draws its content in place, the settings drafts are one
 * store that every render shares, and inviting is answered at once, through
 * `invite-doubles.ts`. The hooks belong to this file's own process.
 */
const doubles = new URL("./invite-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@firna/ui/modal")
      return { url: doubles, shortCircuit: true };
    const resolved = next(specifier, context);
    return context.parentURL !== doubles &&
      (resolved.url.endsWith("/src/settings/dirty.tsx") ||
        resolved.url.endsWith("/src/data/workspaces.ts"))
      ? { url: doubles, shortCircuit: true }
      : resolved;
  },
});

afterEach(() => answers.clear());

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000077",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "free",
  githubInstallationState: "connected",
  version: 1,
};

/** The signed-in reader, Cal, by the address their membership carries. */
const reader: User = {
  id: "01994f10-0000-7000-8000-000000000011",
  name: "Cal",
  email: "Cal@example.com",
  githubConnected: true,
  githubTokenUsable: true,
};

/** One membership, with each field the test sets. */
function member(id: string, over: Partial<Member>): Member {
  return {
    id: "01994f10-0000-7000-8000-0000000001" + id,
    name: "Alex",
    email: "alex@example.com",
    role: "member",
    status: "active",
    version: 1,
    ...over,
  };
}

const cal = member("01", {
  name: "Cal",
  email: "cal@example.com",
  role: "owner",
});
const alex = member("02", {});
const jordan = member("03", {
  name: "jordan@example.com",
  email: "jordan@example.com",
  role: "reviewer",
});
const sam = member("04", {
  name: "sam@example.com",
  email: "sam@example.com",
  status: "invited",
});

/** The pane, read by a reader with `role` over the members `listed`. */
async function pane(role: Workspace["role"], listed?: readonly Member[]) {
  const { MembersPane } = await import("../../../settings/panes/members-pane");
  if (listed) answers.set("members:" + workspace.id, listed);
  return draw(
    { location: tabAt() },
    createElement(MembersPane, { workspace: { ...workspace, role }, reader }),
  );
}

/** How often one text occurs in the markup. */
function count(html: string, text: string): number {
  return html.split(text).length - 1;
}

test("a row menu offers only what the API accepts from its reader", async () => {
  const { rowActions } = await import("../../../settings/panes/member-rows");
  const owner = member("05", { role: "owner" });
  const cases = [
    ["owner reads a member", alex, "owner", 1, ["role", "remove"]],
    ["owner reads the only owner", owner, "owner", 1, []],
    ["owner reads one of two owners", owner, "owner", 2, ["remove"]],
    ["admin reads an owner", owner, "admin", 2, []],
    [
      "admin reads an admin",
      { ...alex, role: "admin" },
      "admin",
      1,
      ["role", "remove"],
    ],
    ["admin reads an invitation", sam, "admin", 1, ["revoke"]],
    [
      "admin reads an owner's invitation",
      { ...sam, role: "owner" },
      "admin",
      1,
      [],
    ],
    ["member reads a member", alex, "member", 1, []],
    ["reviewer reads an invitation", sam, "reviewer", 1, []],
  ] as const;
  for (const [name, person, role, owners, expected] of cases)
    assert.deepEqual(rowActions(person, role, owners), expected, name);
});

test("the list puts people before invitations and marks the reader's own row", async () => {
  const { html, buttons } = await pane("owner", [sam, cal, alex, jordan]);
  assert.ok(html.includes(">People<"));
  // The invitation comes last although the read listed it first.
  const order = ["Cal", "Alex", "jordan@example.com", "sam@example.com"].map(
    (text) => html.indexOf(text),
  );
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
  // The reader's row is found by their address in any case, and says You.
  assert.equal(count(html, ">You<"), 1);
  assert.ok(html.indexOf(">You<") < html.indexOf("alex@example.com"));
  assert.equal(count(html, ">Invited<"), 1);
  // A person known by the address alone shows it once.
  assert.equal(count(html, "jordan@example.com"), 1);
  // Cal is the only owner, so their row keeps the trigger's empty place.
  assert.equal(count(html, "fo-menu-space"), 1);
  assert.deepEqual(
    buttons.map((button) => [button.label, button.testID]),
    [
      ["Invite", "invite-member"],
      ["undefined", "member-actions-" + alex.id],
      ["undefined", "member-actions-" + jordan.id],
      ["undefined", "member-actions-" + sam.id],
    ],
  );
});

test("an admin reads the owners' rows without a menu", async () => {
  const second = member("06", {
    name: "Dana",
    email: "dana@example.com",
    role: "owner",
  });
  const { html, buttons } = await pane("admin", [cal, second, alex]);
  assert.equal(count(html, "fo-menu-space"), 2);
  assert.deepEqual(
    buttons.map((button) => button.testID),
    ["invite-member", "member-actions-" + alex.id],
  );
});

test("the list waits with Invite disabled and one trigger placeholder", async () => {
  // No answer: the members are still being read.
  const owner = await pane("owner");
  assert.ok(owner.html.includes(">People<"));
  assert.deepEqual(
    owner.buttons.map((button) => [button.label, button.disabled]),
    [["Invite", true]],
  );
  assert.equal(count(owner.html, "fo-wait-control"), 1);
  // A reader who manages nobody waits without either control.
  const reviewer = await pane("reviewer");
  assert.deepEqual(reviewer.buttons, []);
  assert.equal(count(reviewer.html, "fo-wait-control"), 0);
});

test("revoking an invitation asks with its address before it revokes", async () => {
  const { RevokeInvitation } =
    await import("../../../settings/panes/member-revoke");
  const { html, buttons } = draw(
    { location: tabAt() },
    createElement(RevokeInvitation, {
      invitation: sam,
      workspace,
      onClose: () => undefined,
      onRevoked: () => undefined,
    }),
  );
  assert.ok(html.includes("Revoke the invitation to sam@example.com?"));
  assert.ok(html.includes("The link in the invitation email stops working."));
  assert.deepEqual(
    buttons.map((button) => [button.label, button.tone]),
    [
      ["Revoke invitation", "danger"],
      ["Keep invitation", "plain"],
    ],
  );
});

test("changing a role describes the chosen role and saves only a change", async () => {
  const { ChangeRole } = await import("../../../settings/panes/member-details");
  const { html, buttons } = draw(
    { location: tabAt() },
    createElement(ChangeRole, {
      member: alex,
      workspace,
      onClose: () => undefined,
      onChanged: () => undefined,
    }),
  );
  assert.ok(html.includes("Change Alex’s role"));
  assert.ok(html.includes("Opens projects and creates new ones."));
  assert.deepEqual(
    buttons.map((button) => [button.label, button.disabled]),
    [
      ["Save role", true],
      ["Cancel", false],
    ],
  );
});

/** The invite modal over the pane, with each close it was asked for counted. */
async function inviteModal() {
  const { InviteMember } =
    await import("../../../settings/panes/member-invite");
  const closed = { count: 0 };
  const drawn = draw(
    { location: tabAt() },
    createElement(InviteMember, {
      workspace,
      costs: undefined,
      onClose: () => void closed.count++,
      onInvited: () => undefined,
    }),
  );
  return { ...drawn, closed };
}

/** The value the drawn Email field shows. */
function typed(html: string): string | undefined {
  return /<input [^>]*id="invitation-email"[^>]*>/
    .exec(html)?.[0]
    .match(/ value="([^"]*)"/)?.[1];
}

/** The press a drawn control takes, by its label. */
function press(
  buttons: readonly { label: string; onPress?: () => void }[],
  label: string,
) {
  const found = buttons.find((button) => button.label === label);
  assert.ok(found?.onPress, label);
  found.onPress();
}

test("a typed address survives Escape, Cancel discards it and a sent invitation clears it", async () => {
  const { drafts, invited, modalCloses } = await import("./invite-doubles");
  const { draftKey } = await import("../../../settings/drafts");
  const field = draftKey("workspace", workspace.id, "invite-email");
  // The reader types an address: the field holds it as a settings draft.
  drafts.hold(field, "riley@example.com");
  const first = await inviteModal();
  assert.equal(typed(first.html), "riley@example.com");
  // Escape or a press outside closes the modal and keeps the address.
  modalCloses.at(-1)?.();
  assert.equal(first.closed.count, 1);
  assert.equal(typed((await inviteModal()).html), "riley@example.com");
  // Cancel closes the modal and discards the address.
  const declined = await inviteModal();
  press(declined.buttons, "Cancel");
  assert.equal(declined.closed.count, 1);
  assert.equal(typed((await inviteModal()).html), "");
  // A sent invitation clears the address once it lands.
  drafts.hold(field, " sam@example.com ");
  const sending = await inviteModal();
  press(sending.buttons, "Send invitation");
  await until(() => sending.closed.count === 1);
  assert.deepEqual(invited, [
    { workspaceId: workspace.id, email: "sam@example.com", role: "reviewer" },
  ]);
  assert.equal(typed((await inviteModal()).html), "");
});
