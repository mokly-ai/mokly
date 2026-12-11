import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { createElement } from "react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { PresenceSlotInput } from "../../viewer/presence-control";
import type { BarPerson } from "../../viewer/presence-menu";

// Expo Router cannot load outside its runtime, so the router resolves to the
// press doubles. The package Button stays the real one, because the bar's
// avatars and counts are drawn inside it.
const doubles = new URL("../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: doubles, shortCircuit: true };
    return next(specifier, context);
  },
});

const people: BarPerson[] = [
  { id: "maya", name: "Maya Chen", color: 1, place: "Home" },
  { id: "sam", name: "Sam", color: 2, place: "Pricing" },
  { id: "alex", name: "Alex", color: 3, place: "Home · #1" },
  { id: "priya", name: "Priya Shah", color: 7, place: "Checkout" },
  { id: "noor", name: "Noor Haddad", color: 5 },
];

function input(overrides: Partial<PresenceSlotInput> = {}): PresenceSlotInput {
  return {
    people,
    reconnecting: false,
    menuOpen: false,
    onMenu: () => undefined,
    onGoTo: () => undefined,
    onFollow: () => undefined,
    onStop: () => undefined,
    ...overrides,
  };
}

async function drawn(compact: boolean, part: ReactNode): Promise<string> {
  const { CompactBarProvider } = await import("../../viewer/bar-width");
  return renderToStaticMarkup(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(CompactBarProvider, {
        compact,
        labels: true,
        children: part,
      }),
    }),
  );
}

async function slot(compact: boolean, overrides?: Partial<PresenceSlotInput>) {
  const { PresenceSlot } = await import("../../viewer/presence-stack");
  return drawn(
    compact,
    createElement(PresenceSlot, { input: input(overrides) }),
  );
}

/** Each button's name, whether it is disabled, and the text inside it. */
function buttons(html: string): string[][] {
  return [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map(
    ([, attributes = "", inside = ""]) => [
      /aria-label="([^"]*)"/.exec(attributes)?.[1] ?? "",
      /\sdisabled=""/.test(attributes) ? "disabled" : "enabled",
      inside.replaceAll(/<[^>]*>/g, ""),
    ],
  );
}

test("the full bar draws three people, each named by their name and place, then the count of the rest", async () => {
  const html = await slot(false, { following: people[2] });
  assert.deepEqual(
    buttons(html).map(([name]) => name),
    ["Maya Chen, Home", "Sam, Pricing", "Alex, Home · #1", "2 more people"],
  );
  assert.match(html, />\+2</);
  assert.equal(html.match(/fo-presence-followed/g)?.length, 1);
  assert.match(html, /fo-presence-followed" data-person-color="violet"/);
});

test("the compact bar draws one control: the first avatar and the count of the rest, or one person and their place", async () => {
  assert.deepEqual(buttons(await slot(true)), [
    ["5 people here", "enabled", "MC+4"],
  ]);
  assert.deepEqual(buttons(await slot(true, { people: people.slice(0, 1) })), [
    ["Maya Chen, Home", "enabled", "MC"],
  ]);
});

test("while the reader follows, the compact bar's control stops following, and the full bar's chip names whom with Stop", async () => {
  const { FollowChip } = await import("../../viewer/presence-follow");
  const alex = people[2];
  assert.ok(alex);
  assert.deepEqual(
    buttons(await slot(true, { following: alex })).map(([name]) => name),
    ["Stop following Alex"],
  );
  assert.deepEqual(
    buttons(await slot(true, { people: [], following: alex })).map(
      ([name]) => name,
    ),
    ["Stop following Alex"],
    "while Alex's tabs are away and nobody is here",
  );
  const chip = await drawn(
    false,
    createElement(FollowChip, { person: alex, onStop: () => undefined }),
  );
  assert.match(chip, />Following Alex</);
  assert.deepEqual(buttons(chip), [["Stop following Alex", "enabled", "Stop"]]);
});

test("while the channel reconnects, the people wait disabled after the Reconnecting status, and a reader alone sees no one", async () => {
  const html = await slot(false, { reconnecting: true });
  assert.match(html, /class="fo-presence fo-presence-waiting"/);
  assert.match(html, /role="status">Reconnecting</);
  assert.deepEqual(
    [...new Set(buttons(html).map(([, state]) => state))],
    ["disabled"],
  );
  assert.doesNotMatch(await slot(false, { people: [] }), /fo-presence|button/);
});

test("a person's menu names them and their place, then Go to and Follow; one without a place offers neither; the list names each person and place", async () => {
  const { PresenceMenuBody } = await import("../../viewer/presence-menu");
  const actions = {
    onPerson: () => undefined,
    onGoTo: () => undefined,
    onFollow: () => undefined,
  };
  const menu = async (
    target: { kind: "person"; id: string } | { kind: "people"; ids: string[] },
  ) =>
    drawn(false, createElement(PresenceMenuBody, { target, people, actions }));
  const maya = await menu({ kind: "person", id: "maya" });
  assert.match(
    maya,
    /fo-canvas-menu-name">Maya Chen<.*fo-presence-menu-place" title="Home">Home</s,
  );
  assert.deepEqual(
    buttons(maya).map(([, , text]) => text),
    ["Go to", "Follow"],
  );
  assert.deepEqual(buttons(await menu({ kind: "person", id: "noor" })), []);
  assert.deepEqual(
    buttons(await menu({ kind: "people", ids: ["priya", "noor"] })).map(
      ([name]) => name,
    ),
    ["Priya Shah, Checkout", "Noor Haddad"],
  );
});
