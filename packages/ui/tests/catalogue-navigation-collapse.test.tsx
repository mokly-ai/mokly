import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import { CatalogueNavigation } from "../src/catalogue-navigation/catalogue-navigation.js";

import { assertSameElement } from "./dom-assertions.js";
import { column } from "./navigation-fixture.js";

test("Collapse all is an icon whose tooltip shows its name", () => {
  render(<CatalogueNavigation {...column()} />);
  const collapse = screen.getByRole("button", { name: "Collapse all" });
  assert.equal(collapse.textContent, "");
  assert.ok(collapse.querySelector("svg"));
  assert.equal(collapse.title, "Collapse all");
  fireEvent.pointerEnter(collapse, { pointerType: "mouse" });
  const tip = document.querySelector(".mbk-key-tip");
  assert.equal(tip?.textContent, "Collapse all");
  assert.equal(tip?.getAttribute("data-side"), "below");
  // The drawn tooltip takes the place of the browser's own.
  assert.equal(collapse.title, "");
  fireEvent.pointerLeave(collapse, { pointerType: "mouse" });
  assertSameElement(document.querySelector(".mbk-key-tip"), null);
  assert.equal(collapse.title, "Collapse all");
});
