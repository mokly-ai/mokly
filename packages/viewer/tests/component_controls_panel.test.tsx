import assert from "node:assert/strict";
import { test } from "node:test";

import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { PropSchema } from "@mokly/model";

import { encodeProps } from "../src/components/codec.js";
import { CONTROLS_COPY } from "../src/shell/component_controls_copy.js";
import {
  EditStatus,
  type ControlsFocus,
} from "../src/shell/component_controls_panel.js";
import type { ControlsMode } from "../src/shell/component_controls_state.js";

import {
  actions,
  buttons,
  edited,
  html,
  panel,
  target,
} from "./controls_panel_fixture.js";

/** The props that the container passes to the `@mokly/ui` panel. */
function passed(node: ReactNode): Readonly<Record<string, unknown>> {
  assert.ok(isValidElement<Record<string, unknown>>(node));
  return node.props;
}

/** The names a panel gives the elements that recovery actions focus. */
function focusNames(mode: ControlsMode): ControlsFocus[] {
  const names: ControlsFocus[] = [];
  renderToStaticMarkup(
    panel(
      mode,
      {},
      {
        focus: (name) => {
          names.push(name);
          return () => undefined;
        },
      },
    ),
  );
  return names.sort();
}

test("saved props: Edit props and the fields, without a count or a Reset", () => {
  const markup = html("editable");
  assert.match(
    markup,
    /<h3 class="mbk-controls-title mbk-reset" tabindex="-1">Edit props<\/h3>/,
  );
  assert.match(
    markup,
    /<p class="mbk-controls-restored mbk-reset" role="status"><\/p>/,
  );
  assert.doesNotMatch(
    markup,
    /role="alert"|edited|Undo|Reset|<fieldset[^>]*disabled/,
  );
  assert.match(markup, /<input[^>]*value="Continue"/);
});

test("edited props: an Undo on the row, the count, and Reset, which restores the saved props", () => {
  const node = panel("editable", { edited });
  assert.match(
    renderToStaticMarkup(node),
    /<span class="mbk-controls-edited mbk-reset">1 prop edited<\/span>/,
  );
  assert.deepEqual(buttons(node), ["", "Reset to Default"]);
  assert.match(
    renderToStaticMarkup(node),
    /data-prop-edited="".*?<button aria-label="Undo label"/,
  );
  assert.match(
    renderToStaticMarkup(node),
    /<button class="mbk-controls-reset mbk-reset" type="button">Reset to Default<\/button>/,
  );
  assert.equal(passed(node).onReset, actions.onReset);
  assert.match(
    html("editable", { notice: "restored" }),
    /<p class="mbk-controls-restored mbk-reset" role="status">Saved props restored\.<\/p>/,
  );
});

test("a render in flight keeps the panel and names itself in its own region", () => {
  const markup = html("editable", { edited, notice: "pending" });
  assert.doesNotMatch(markup, /role="alert"|Updating preview/);
  assert.equal(
    renderToStaticMarkup(<EditStatus pending />),
    `<p class="mbk-edit-status mbk-reset" role="status"><span aria-hidden="true" class="mbk-pending-dot mbk-reset"></span>${CONTROLS_COPY.updating}</p>`,
  );
  assert.equal(
    renderToStaticMarkup(<EditStatus pending={false} />),
    '<p class="mbk-edit-status mbk-reset" role="status"></p>',
  );
});

test("a failed render keeps the edits, names the props that the preview shows, and offers Try again", () => {
  const failed = { edited, notice: "failed" } as const;
  const node = panel("editable", failed);
  assert.match(
    renderToStaticMarkup(node),
    /<div class="mbk-control-alert mbk-reset" role="alert"><strong class="mbk-reset">The preview could not be updated<\/strong><p class="mbk-reset">Your edits are kept\. The preview shows the saved props\.<\/p><button[^>]*>Try again<\/button><\/div>/,
  );
  assert.deepEqual(buttons(node), ["Try again", "", "Reset to Default"]);
  assert.equal(passed(node).onRetry, actions.onRetry);
  // After an edit rendered, the frames keep it: the last valid props.
  assert.match(
    html("editable", failed, { preview: "edited" }),
    /<div class="mbk-control-alert mbk-reset" role="alert"><strong class="mbk-reset">The preview could not be updated<\/strong><p class="mbk-reset">Your edits are kept\. The preview shows the last valid props\.<\/p><button[^>]*>Try again<\/button><\/div>/,
  );
});

test("an expired preview keeps the edits and offers Update preview", () => {
  const node = panel("editable", { edited, notice: "expired" });
  assert.match(
    renderToStaticMarkup(node),
    /<strong class="mbk-reset">The preview of your edits expired<\/strong><p class="mbk-reset">Your edits are kept\. The preview shows the saved props\.<\/p><button[^>]*>Update preview<\/button>/,
  );
  assert.deepEqual(buttons(node), ["Update preview", "", "Reset to Default"]);
  assert.equal(passed(node).onRetry, actions.onRetry);
});

test("invalid values: highlighted fields with the props that the preview shows, or values not valid together", () => {
  const invalid = { edited, notice: "invalid" } as const;
  assert.match(
    html("editable", invalid),
    /<p class="mbk-control-alert mbk-reset" role="alert">Check the highlighted values\. The preview shows the saved props\.<\/p>/,
  );
  assert.match(
    html("editable", invalid, { preview: "edited" }),
    /<p class="mbk-control-alert mbk-reset" role="alert">Check the highlighted values\. The preview shows the last valid props\.<\/p>/,
  );
  const node = panel("editable", { edited, notice: "invalid-together" });
  assert.match(
    renderToStaticMarkup(node),
    /<p class="mbk-control-alert mbk-reset" role="alert">These values are not valid together\.<\/p>/,
  );
  assert.deepEqual(buttons(node), ["", "Reset to Default"]);
});

test("fields wait while editing starts, and a failed start offers Try again", () => {
  const preparing = html("preparing");
  assert.match(
    preparing,
    /<p class="mbk-controls-notice mbk-reset" role="status" tabindex="-1">Preparing to edit props…<\/p><fieldset class="mbk-control-fieldset mbk-reset" disabled="">/,
  );
  const node = panel("preparing-failed");
  const markup = renderToStaticMarkup(node);
  assert.match(
    markup,
    /<p class="mbk-control-alert mbk-reset" role="alert">Editing could not start\. <button[^>]*>Try again<\/button><\/p><fieldset class="mbk-control-fieldset mbk-reset" disabled="">/,
  );
  assert.doesNotMatch(markup, /Preparing to edit props/);
  assert.deepEqual(buttons(node), ["Try again"]);
  assert.equal(passed(node).onStart, actions.onStart);
});

test("recovery actions can focus the heading, the fields, and the start status", () => {
  assert.deepEqual(focusNames("editable"), ["fields", "heading"]);
  assert.deepEqual(focusNames("preparing"), ["fields", "heading", "notice"]);
  assert.deepEqual(focusNames("published"), ["heading"]);
  assert.match(
    html("published"),
    /<h3 class="mbk-reset" tabindex="-1">Saved props<\/h3>/,
  );
});

test("saved props without fields name the reason and every control's value", () => {
  for (const [mode, notice] of [
    ["published", CONTROLS_COPY.published],
    ["removed", CONTROLS_COPY.removed],
  ] as const) {
    const node = panel(mode);
    const markup = renderToStaticMarkup(node);
    assert.match(
      markup,
      new RegExp(
        `^<section class="mbk-component-controls mbk-reset"><div class="mbk-controls-heading mbk-reset"><h3 class="mbk-reset" tabindex="-1">Saved props</h3><p class="mbk-reset">Default</p></div><p class="mbk-controls-notice mbk-reset">${notice}</p>`,
      ),
    );
    assert.match(
      markup,
      /<dl aria-label="Supplied props" class="mbk-props mbk-reset"><div class="mbk-reset"><dt class="mbk-reset">hint<\/dt><dd class="mbk-reset"><code class="mbk-reset">Not set<\/code><\/dd><\/div><div class="mbk-reset"><dt class="mbk-reset">label<\/dt><dd class="mbk-reset"><code class="mbk-reset">&quot;Continue&quot;<\/code><\/dd><\/div><\/dl>/,
    );
    assert.doesNotMatch(markup, /<input|<table|Reset to|edited/);
    assert.deepEqual(buttons(node), []);
  }
});

test("saved props show Not set for an unset prop with an inherited name", () => {
  assert.match(
    html(
      "published",
      {},
      {
        shown: {
          ...target,
          propSchema: {
            type: "object",
            additionalProperties: false,
            properties: { toString: { type: "string" } },
          } as unknown as PropSchema,
          props: encodeProps({}),
          controls: { toString: { kind: "text" as const } },
          controlOrder: ["toString"],
        },
      },
    ),
    /<dt class="mbk-reset">toString<\/dt><dd class="mbk-reset"><code class="mbk-reset">Not set<\/code><\/dd>/,
  );
});

test("under the fields, the form lists the props that no control edits, and the slots", () => {
  const markup = html(
    "editable",
    {},
    {
      shown: {
        ...target,
        props: encodeProps({ label: "Continue", destination: "details" }),
        suppliedSlots: ["header"],
      },
    },
  );
  const rows = /<dl aria-label="Read-only props".*<\/dl>/.exec(markup)?.[0];
  assert.deepEqual(
    [...(rows ?? "").matchAll(/<dt[^>]*>(.*?)<\/dt>/g)].map(([, name]) => name),
    ["destination", "Slots"],
  );
  assert.match(rows ?? "", /&quot;details&quot;.*header/);
  assert.doesNotMatch(html("editable"), /Read-only props/);
});

test("an entry without controls shows read-only props and slots; without props, one line", () => {
  const readOnly = html(
    "read-only",
    {},
    {
      shown: {
        ...target,
        title: "Badge",
        controls: {},
        controlOrder: [],
        suppliedSlots: ["header"],
      },
    },
  );
  assert.match(
    readOnly,
    /<h3 class="mbk-reset" tabindex="-1">Saved props<\/h3><p class="mbk-reset">Badge<\/p>/,
  );
  assert.match(
    readOnly,
    /<p class="mbk-controls-notice mbk-reset">These props are read-only\.<\/p><dl aria-label="Supplied props" class="mbk-props mbk-reset"><div class="mbk-reset"><dt class="mbk-reset">label<\/dt><dd class="mbk-reset"><code class="mbk-reset">&quot;Continue&quot;<\/code><\/dd><\/div><\/dl><h4 class="mbk-reset">Slots<\/h4><p class="mbk-reset">header<\/p>/,
  );
  assert.doesNotMatch(readOnly, /Not set|hint/);
  assert.equal(
    html("no-props"),
    '<p class="mbk-empty-copy mbk-reset">This entry renders without props.</p>',
  );
});
