import assert from "node:assert/strict";
import { test } from "node:test";

import { inputInput } from "../components/input";

import { wrapperMarkup } from "./wrapper-markup";

/**
 * What the registered input draws for each kind of field: its help and its
 * error tied to the field, and what each type asks of the keyboard and of a
 * password manager.
 */

const context = { viewport: "desktop", colorScheme: "light" } as const;

test("static fields associate help and errors without controlled-value warnings", (t) => {
  const errors = t.mock.method(console, "error", () => {});
  for (const error of [undefined, "Enter a complete email address."]) {
    const node = inputInput.render(
      {
        label: "Email",
        name: "fixture-email",
        type: "email",
        value: "sam@",
        helper: "Use your work email.",
        error,
      },
      context,
    );
    const html = wrapperMarkup(node, context);
    assert.match(html, /aria-labelledby="[^"]+-label"/);
    assert.match(html, /aria-describedby="[^"]+-(?:hint|error)"/);
    assert.match(html, /id="fixture-email"/);
    assert.ok(html.includes(error ?? "Use your work email."));
    if (error) {
      assert.match(html, /aria-invalid="true"/);
      assert.match(html, /role="alert"/);
      assert.ok(!html.includes("Use your work email."));
    }
  }
  assert.equal(errors.mock.callCount(), 0);
});

test("identifier fields disable keyboard rewriting without changing prose fields", () => {
  const renderField = (type: "identifier" | "text") =>
    wrapperMarkup(
      inputInput.render(
        {
          label: type === "identifier" ? "Project slug" : "Project name",
          name: type,
          type,
          value: type === "identifier" ? "mokly-cloud" : "Mokly Cloud",
        },
        context,
      ),
      context,
    );

  const identifier = renderField("identifier");
  assert.match(identifier, /autoCapitalize="none"/);
  assert.match(identifier, /autoCorrect="off"/);
  assert.match(identifier, /spellCheck="false"/);

  const prose = renderField("text");
  assert.match(prose, /autoCapitalize="sentences"/);
  assert.match(prose, /autoCorrect="on"/);
  assert.match(prose, /spellCheck="true"/);
});

test("a password field masks what the reader typed and asks for the current password", () => {
  const html = wrapperMarkup(
    inputInput.render(
      {
        label: "Password",
        name: "password",
        type: "password",
        value: "typed-password",
      },
      context,
    ),
    context,
  );
  assert.match(html, /type="password"/);
  assert.match(html, /autoComplete="current-password"/);
  assert.match(html, /autoCapitalize="none"/);
  assert.match(html, /autoCorrect="off"/);
  assert.match(html, /spellCheck="false"/);
});

test("a secret field masks what the reader pasted and asks for no saved password", () => {
  const html = wrapperMarkup(
    inputInput.render(
      {
        label: "Anthropic API key",
        name: "secret",
        type: "secret",
        value: "pasted-secret",
      },
      context,
    ),
    context,
  );
  assert.match(html, /type="password"/);
  assert.match(html, /autoComplete="off"/);
  assert.match(html, /autoCapitalize="none"/);
  assert.match(html, /autoCorrect="off"/);
  assert.match(html, /spellCheck="false"/);
});
