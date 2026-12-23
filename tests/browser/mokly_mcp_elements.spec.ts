import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import type { McpProcess } from "./mokly_mcp_process.js";
import { text } from "./mokly_mcp_results.js";
import { withServer } from "./mokly_mcp_server.js";

const MEMBERS = "example/team/members";
const MEMBER = "example/components/workspace-member";
const INVITE = "example/team/invite-teammate";

/** The FNV-1a digest of the own text of an element, as the viewer gives it. */
function digest(own: string): number {
  let hash = 2166136261;
  const words = own.replace(/[\t\n\f\r ]+/g, " ").replace(/^ | $/g, "");
  for (const byte of new TextEncoder().encode(words))
    hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return hash;
}

/** The parsed JSON text of a successful tool result. */
function answer(result: { isError: boolean }, json: string): unknown {
  expect(result.isError, json).toBe(false);
  return JSON.parse(json);
}

/** The key of the instance `owner` in the first view of the members screen. */
async function ownerKey(server: McpProcess): Promise<string> {
  const result = await server.call("entry_details", { path: MEMBERS });
  const details = answer(result, text(result));
  expect(details).toMatchObject({
    path: MEMBERS,
    kind: "screen",
    components: expect.arrayContaining([
      expect.objectContaining({ path: MEMBER, title: "Workspace member" }),
    ]),
  });
  const parsed = details as {
    views: { instances: { id: string; key: string }[] }[];
  };
  const owner = parsed.views[0]?.instances.find((item) => item.id === "owner");
  if (!owner) throw new Error("The members screen has no owner instance");
  return owner.key;
}

/** The description of the name of the owner in the members screen. */
function ownerName(key: string, path: number[]) {
  return {
    screenPath: MEMBERS,
    viewport: "mobile",
    colorScheme: "light",
    owner: { kind: "instance", key, copy: 0 },
    path,
    tag: "span",
    id: null,
    className: "member-name",
    text: digest("Maya Chen"),
  };
}

test("entry_details and describe_element find a selected element in the example serve", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const key = await ownerKey(server);

    const exact = await server.call("describe_element", {
      element: ownerName(key, [0, 1, 0]),
    });
    expect(answer(exact, text(exact))).toMatchObject({
      match: "exact",
      tag: "span",
      className: "member-name",
      text: "Maya Chen",
      html: '<span class="member-name">Maya Chen</span>',
      styles: { "font-weight": "600" },
      component: { key, id: "owner", path: MEMBER },
    });

    const moved = await server.call("describe_element", {
      element: ownerName(key, [3, 1, 0]),
    });
    expect(answer(moved, text(moved))).toMatchObject({
      match: "guess",
      text: "Maya Chen",
    });

    const missing = await server.call("describe_element", {
      element: { ...ownerName(key, [0, 1, 0]), className: "gone", text: 1 },
    });
    expect(missing.isError).toBe(true);
    expect(text(missing)).toBe(
      `No element of ${MEMBERS} matches this description now. The page changed since it was described. Call render_entry.`,
    );
  });
});

test("describe_element finds an element of the root region in a use case step", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const notice = "Invitation sent to sam@fernhill.example.";
    const result = await server.call("describe_element", {
      element: {
        screenPath: INVITE,
        stepIndex: 2,
        viewport: "desktop",
        colorScheme: "dark",
        owner: null,
        path: [0, 1, 1],
        tag: "p",
        id: null,
        className: "notice",
        text: digest(notice),
      },
    });
    expect(answer(result, text(result))).toMatchObject({
      match: "exact",
      text: notice,
      component: null,
    });
  });
});
