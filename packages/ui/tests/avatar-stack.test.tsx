import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";

import type { PresencePerson } from "../src/avatar-menu/avatar-menu.js";
import {
  AvatarStack,
  type AvatarMenuTarget,
} from "../src/avatar-stack/avatar-stack.js";

import { assertSameElement } from "./dom-assertions.js";

const maya: PresencePerson = {
  color: 1,
  id: "maya",
  kind: "person",
  name: "Maya Chen",
  place: "Home",
};
const sam: PresencePerson = {
  color: 2,
  id: "sam",
  kind: "person",
  name: "Sam",
  place: "Pricing",
};
const alex: PresencePerson = {
  color: 3,
  id: "alex",
  kind: "person",
  name: "Alex",
  place: "Home · #1",
};
const priya: PresencePerson = {
  color: 7,
  id: "priya",
  kind: "person",
  name: "Priya Shah",
  place: "Checkout",
};
const jordan: PresencePerson = {
  color: 6,
  id: "jordan",
  kind: "person",
  name: "Jordan Lee",
  place: "Home",
};
const PEOPLE = [maya, sam, alex, priya, jordan];

/** A stack whose choices land in `heard`. */
function stack(
  heard: string[],
  props: Partial<ComponentProps<typeof AvatarStack>> = {},
) {
  return (
    <AvatarStack
      onFollow={(id) => heard.push(`follow ${id}`)}
      onGoTo={(id) => heard.push(`go to ${id}`)}
      people={PEOPLE}
      {...props}
    />
  );
}

/** The names of the open menu's rows, or none while no menu is open. */
function rows(): string[] {
  return screen
    .queryAllByRole("menuitem")
    .map((row) => row.getAttribute("aria-label") ?? row.textContent ?? "");
}

test("the full bar draws three people, the count of the rest, and a ring on the followed person", () => {
  render(stack([], { following: "alex" }));
  const buttons = screen.getAllByRole("button");
  assert.deepEqual(
    buttons.map((button) => button.getAttribute("aria-label")),
    ["Maya Chen, Home", "Sam, Pricing", "Alex, Home · #1", "2 more people"],
  );
  assert.deepEqual(
    buttons.map((button) => button.textContent),
    ["MC", "S", "A", "+2"],
  );
  assert.deepEqual(
    buttons.map((button) =>
      button.parentElement?.hasAttribute("data-followed"),
    ),
    [false, false, true, false],
  );
});

test("a person's menu offers Go to and Follow, and gives focus back to their avatar", () => {
  const heard: string[] = [];
  render(stack(heard));
  const avatar = screen.getByRole("button", { name: "Maya Chen, Home" });
  fireEvent.click(avatar);
  assert.equal(avatar.getAttribute("aria-expanded"), "true");
  assert.equal(
    screen.getByRole("menu").getAttribute("aria-label"),
    "Maya Chen",
  );
  assert.deepEqual(rows(), ["Go to", "Follow"]);
  const goTo = screen.getByRole("menuitem", { name: "Go to" });
  assertSameElement(document.activeElement, goTo);
  fireEvent.keyDown(goTo, { key: "ArrowDown" });
  const follow = screen.getByRole("menuitem", { name: "Follow" });
  assertSameElement(document.activeElement, follow);
  fireEvent.click(follow);
  assert.deepEqual(heard, ["follow maya"]);
  assert.deepEqual(rows(), []);
  assertSameElement(document.activeElement, avatar);
  fireEvent.click(avatar);
  fireEvent.keyDown(screen.getByRole("menuitem", { name: "Go to" }), {
    key: "Escape",
  });
  assert.deepEqual(rows(), []);
  assertSameElement(document.activeElement, avatar);
  fireEvent.click(avatar);
  fireEvent.pointerDown(document.body);
  assert.deepEqual(rows(), []);
});

test("the count opens the list of the rest, and a row opens that person's menu", () => {
  const heard: string[] = [];
  render(stack(heard));
  fireEvent.click(screen.getByRole("button", { name: "2 more people" }));
  assert.equal(
    screen.getByRole("menu").getAttribute("aria-label"),
    "People here",
  );
  assert.deepEqual(rows(), ["Priya Shah, Checkout", "Jordan Lee, Home"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Jordan Lee, Home" }));
  assert.deepEqual(rows(), ["Go to", "Follow"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Go to" }));
  assert.deepEqual(heard, ["go to jordan"]);
});

test("the compact bar draws one control for everyone, which a host can open in its own sheet", () => {
  const sheets: AvatarMenuTarget[] = [];
  const { rerender } = render(
    stack([], { compact: true, onSheet: (target) => sheets.push(target) }),
  );
  const control = screen.getByRole("button", { name: "5 people here" });
  assert.equal(control.textContent, "MC+4");
  fireEvent.click(control);
  assert.deepEqual(sheets, [
    { kind: "people", ids: ["maya", "sam", "alex", "priya", "jordan"] },
  ]);
  assert.deepEqual(rows(), []);
  rerender(stack([], { compact: true, people: [maya] }));
  fireEvent.click(screen.getByRole("button", { name: "Maya Chen, Home" }));
  assert.deepEqual(rows(), ["Go to", "Follow"]);
});

test("a person's menu closes on departure and an open list follows replacement people", () => {
  const { rerender } = render(stack([]));
  const others = () =>
    screen.getByRole("button", { name: /^\d+ more (?:person|people)$/u });
  fireEvent.click(others());
  fireEvent.click(screen.getByRole("menuitem", { name: "Jordan Lee, Home" }));
  assert.deepEqual(rows(), ["Go to", "Follow"]);
  rerender(stack([], { people: [maya, sam, alex, priya] }));
  assertSameElement(screen.queryByRole("menu"), null);
  assert.equal(others().getAttribute("aria-expanded"), "false");
  rerender(stack([]));
  fireEvent.click(others());
  assert.deepEqual(rows(), ["Priya Shah, Checkout", "Jordan Lee, Home"]);
  // Two others arrive in place of the two in the open list.
  rerender(
    stack([], {
      people: [
        maya,
        sam,
        alex,
        { ...priya, id: "noor", name: "Noor" },
        { ...jordan, id: "tomas", name: "Tomas" },
      ],
    }),
  );
  assert.deepEqual(rows(), ["Noor, Checkout", "Tomas, Home"]);
  rerender(stack([], { reconnecting: true }));
  assertSameElement(screen.queryByRole("menu"), null);
  assert.equal(screen.getByRole("status").textContent, "Reconnecting");
  assert.deepEqual(
    screen
      .getAllByRole("button")
      .map((button) => button.hasAttribute("disabled")),
    [true, true, true, true],
  );
  // A person whose page shows no publication offers neither action.
  rerender(stack([], { people: [{ ...maya, place: undefined }] }));
  fireEvent.click(screen.getByRole("button", { name: "Maya Chen" }));
  assertSameElement(screen.queryByRole("menu"), null);
});

test("an open overflow lists the current people behind its count", () => {
  const { rerender } = render(stack([]));
  fireEvent.click(screen.getByRole("button", { name: "2 more people" }));
  rerender(stack([], { people: [sam, alex, priya, jordan] }));
  assert.equal(
    screen
      .getByRole("button", { name: "1 more person" })
      .getAttribute("aria-expanded"),
    "true",
  );
  assert.deepEqual(rows(), ["Jordan Lee, Home"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Jordan Lee, Home" }));
  assert.deepEqual(rows(), ["Go to", "Follow"]);
  rerender(stack([], { people: [jordan, alex, priya, sam] }));
  assertSameElement(screen.queryByRole("menu"), null);
});

test("overflow stays closed and moves focus to the last avatar when its control disappears", () => {
  const four = [maya, sam, alex, priya];
  const { rerender } = render(stack([], { people: four }));
  fireEvent.click(screen.getByRole("button", { name: "1 more person" }));
  assertSameElement(
    document.activeElement,
    screen.getByRole("menuitem", { name: "Priya Shah, Checkout" }),
  );
  const three = [sam, alex, priya];
  rerender(stack([], { people: three }));
  assertSameElement(screen.queryByRole("menu"), null);
  const focused = document.activeElement;
  rerender(stack([], { people: [...three, jordan] }));
  assertSameElement(screen.queryByRole("menu"), null);
  assertSameElement(
    focused,
    screen.getByRole("button", { name: "Priya Shah, Checkout" }),
  );
  assertSameElement(document.activeElement, focused);
});

test("the compact control reports whether the host sheet is open", () => {
  const sheets: AvatarMenuTarget[] = [];
  const host = {
    compact: true,
    onSheet: (target: AvatarMenuTarget) => sheets.push(target),
  };
  const { rerender } = render(stack([], { ...host, sheetOpen: false }));
  const control = screen.getByRole("button", { name: "5 people here" });
  fireEvent.click(control);
  assert.deepEqual(sheets, [
    { kind: "people", ids: ["maya", "sam", "alex", "priya", "jordan"] },
  ]);
  assert.equal(control.getAttribute("aria-expanded"), "false");
  rerender(stack([], { ...host, sheetOpen: true }));
  assert.equal(control.getAttribute("aria-expanded"), "true");
  assertSameElement(screen.queryByRole("menu"), null);
  rerender(stack([], { ...host, sheetOpen: false }));
  assert.equal(control.getAttribute("aria-expanded"), "false");
});

test("a person whose id names another control opens only their own menu", () => {
  render(stack([], { people: [{ ...maya, id: "others" }, sam, alex, priya] }));
  fireEvent.click(screen.getByRole("button", { name: "Maya Chen, Home" }));
  assert.deepEqual(
    screen.getAllByRole("menu").map((menu) => menu.getAttribute("aria-label")),
    ["Maya Chen"],
  );
  assert.equal(
    screen
      .getByRole("button", { name: "1 more person" })
      .getAttribute("aria-expanded"),
    "false",
  );
});
