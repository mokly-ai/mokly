import assert from "node:assert/strict";
import { test } from "node:test";

import { control, drawn, textOf } from "./pill-render";
import type { Pill } from "./pill-render";

const branch: Pill = {
  label: "calummoore/sydney-v1",
  kind: "branch",
  status: { state: "publishing", detail: "Publishing now", sha: "72d6047" },
};

test("the full pill is one Button, named and titled by every word it shows", async () => {
  const html = await drawn(branch, false);
  const { name, inside } = control(html);
  assert.equal(name, "calummoore/sydney-v1, Publishing now, 72d6047");
  // The frame holds the Button inside the boxless boundary of its scoped
  // theme, so the Button fills the frame.
  assert.match(
    html,
    /<span class="fo-canvas-pill" title="([^"]*)"><div style="display:contents;[^"]*"><button/,
  );
  assert.equal(html.match(/class="fo-canvas-pill" title="([^"]*)"/)?.[1], name);
  // The Button draws the branch in mono, the state's phrase and the short
  // SHA itself, and its name holds every word that they show.
  const shown = [
    textOf(inside, "fo-canvas-pill-name fo-canvas-pill-branch"),
    textOf(inside, "fo-top-state-detail"),
    textOf(inside, "mono-value"),
  ];
  assert.deepEqual(shown, [
    "calummoore/sydney-v1",
    "Publishing now",
    "72d6047",
  ]);
  for (const words of shown) assert.ok(name.includes(words), words);
  assert.ok(inside.includes('class="fo-canvas-pill-glyph"'));
  assert.ok(inside.includes('class="fo-canvas-pill-chevron"'));
});

test("the compact pill shows the branch's last segment and keeps the whole name", async () => {
  const { name, inside } = control(await drawn(branch, true));
  assert.equal(name, "calummoore/sydney-v1, Publishing now, 72d6047");
  const shown = textOf(inside, "fo-canvas-pill-name fo-canvas-pill-branch");
  assert.equal(shown, "sydney-v1");
  assert.ok(name.includes(shown));
  assert.ok(
    inside.startsWith(
      '<span class="fo-canvas-pill-content"><span class="fo-canvas-pill-mark">',
    ),
  );
});

const pull: Pill = {
  label: "#42 Name the pull request",
  kind: "pullRequest",
  status: { state: "ready", detail: "Ready", author: "Alex", sha: "9c2f5ae" },
};

test("a pull request keeps its number in semibold before its title in sans", async () => {
  for (const [compact, shown] of [
    [false, "#42 Name the pull request"],
    [true, "#42"],
  ] as const) {
    const { name, inside } = control(await drawn(pull, compact));
    assert.equal(name, "#42 Name the pull request, Alex · Ready, 9c2f5ae");
    assert.equal(textOf(inside, "fo-canvas-pill-name"), shown);
    assert.equal(textOf(inside, "fo-canvas-pill-number"), "#42");
    assert.doesNotMatch(inside, /fo-canvas-pill-branch/);
  }
});

test("a pull request's author leads its state, and a ready one shows the author alone", async () => {
  // A ready pull request's mark stands for Ready, so the full pill shows only
  // its author, and the name keeps the state in words.
  const ready = control(await drawn(pull, false));
  assert.equal(textOf(ready.inside, "fo-top-state-detail"), "Alex");
  const publishing = control(
    await drawn(
      {
        ...pull,
        status: {
          ...pull.status,
          state: "publishing",
          detail: "Publishing now",
        },
      },
      false,
    ),
  );
  assert.equal(
    publishing.name,
    "#42 Name the pull request, Alex · Publishing now, 9c2f5ae",
  );
  assert.equal(
    textOf(publishing.inside, "fo-top-state-detail"),
    "Alex · Publishing now",
  );
});

test("a name that stands in for a reference draws no glyph and reads in sans", async () => {
  const { name, inside } = control(
    await drawn({ label: "This build", status: { detail: "Loading" } }, false),
  );
  assert.equal(name, "This build, Loading");
  assert.equal(textOf(inside, "fo-canvas-pill-name"), "This build");
  assert.doesNotMatch(inside, /fo-canvas-pill-glyph|fo-canvas-pill-branch/);
});
