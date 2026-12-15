import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import {
  PersonAvatar,
  personInitials,
} from "../src/person-avatar/person-avatar.js";

test("an avatar shows the first letter of each of the first two words and hides from assistive technology", () => {
  assert.deepEqual(
    [
      "Maya Chen",
      "Sam",
      "tomás ruiz",
      "jordan.lee@example.com",
      "Ada Lovelace Byron",
      "!!",
    ].map(personInitials),
    ["MC", "S", "TR", "JL", "AL", "?"],
  );
  const { container } = render(
    <PersonAvatar person={{ color: 1, name: "Maya Chen" }} />,
  );
  const avatar = container.firstElementChild;
  assert.equal(avatar?.textContent, "MC");
  assert.equal(avatar?.getAttribute("aria-hidden"), "true");
});

test("a colour index names the people role of the palette at that index", () => {
  const { container } = render(
    <>
      <PersonAvatar person={{ color: 0, name: "Pink" }} />
      <PersonAvatar person={{ color: 5, name: "Red" }} />
      <PersonAvatar person={{ color: 7, name: "Fuchsia" }} />
    </>,
  );
  const roles = [...container.children].map((avatar) => {
    const style = (avatar as HTMLElement).style;
    return [
      style.getPropertyValue("--mbk-person"),
      style.getPropertyValue("--mbk-on-person"),
    ];
  });
  assert.deepEqual(roles, [
    ["var(--cv-people-pink-fill)", "var(--cv-people-pink-ink)"],
    ["var(--cv-people-red-fill)", "var(--cv-people-red-ink)"],
    ["var(--cv-people-fuchsia-fill)", "var(--cv-people-fuchsia-ink)"],
  ]);
});
