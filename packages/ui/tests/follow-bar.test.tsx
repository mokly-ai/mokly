import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import { FollowBar } from "../src/follow-bar/follow-bar.js";

const alex = { color: 3, name: "Alex" } as const;

test("the follow chip names whom the reader follows, and Stop stops following", () => {
  let stops = 0;
  const { container, rerender } = render(
    <FollowBar onStop={() => (stops += 1)} person={alex} />,
  );
  assert.equal(container.textContent, "AFollowing AlexStop");
  fireEvent.click(screen.getByRole("button", { name: "Stop following Alex" }));
  assert.equal(stops, 1);
  rerender(<FollowBar compact onStop={() => (stops += 1)} person={alex} />);
  const control = screen.getByRole("button", { name: "Stop following Alex" });
  assert.equal(control.textContent, "AFollowing");
  fireEvent.click(control);
  assert.equal(stops, 2);
});
