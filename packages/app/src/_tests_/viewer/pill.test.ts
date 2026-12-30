import assert from "node:assert/strict";
import { test } from "node:test";

import { control, drawn, textOf } from "./pill-render";
import type { Pill } from "./pill-render";

const branch: Pill = {
  label: "calummoore/sydney-v1",
  kind: "branch",
  status: { sha: "72d6047" },
};

test("the full pill is one Button, named and titled by every word it shows", async () => {
  const html = await drawn(branch, false);
  const { name, inside } = control(html);
  assert.equal(name, "calummoore/sydney-v1, 72d6047");
  // The frame holds the Button inside the boxless boundary of its scoped
  // theme, so the Button fills the frame.
  assert.match(
    html,
    /<span class="fo-canvas-pill" title="([^"]*)"><div style="display:contents;[^"]*"><button/,
  );
  assert.equal(html.match(/class="fo-canvas-pill" title="([^"]*)"/)?.[1], name);
  // The Button draws the branch in mono and the short SHA itself, and its
  // name holds every word that they show. It names no state.
  const shown = [
    textOf(inside, "fo-canvas-pill-name fo-canvas-pill-branch"),
    textOf(inside, "mono-value"),
  ];
  assert.deepEqual(shown, ["calummoore/sydney-v1", "72d6047"]);
  for (const words of shown) assert.ok(name.includes(words), words);
  assert.ok(inside.includes('class="fo-canvas-pill-glyph"'));
  assert.ok(inside.includes('class="fo-canvas-pill-rule"'));
  assert.ok(inside.includes('class="fo-canvas-pill-chevron"'));
  assert.doesNotMatch(inside, /fo-state-mark|fo-top-state-detail/);
});

test("the compact pill shows the branch's last segment and keeps the whole name", async () => {
  const { name, inside } = control(await drawn(branch, true));
  assert.equal(name, "calummoore/sydney-v1, 72d6047");
  const shown = textOf(inside, "fo-canvas-pill-name fo-canvas-pill-branch");
  assert.equal(shown, "sydney-v1");
  assert.ok(name.includes(shown));
  assert.ok(
    inside.startsWith(
      '<span class="fo-canvas-pill-content"><span class="fo-canvas-pill-glyph">',
    ),
  );
});

const pull: Pill = {
  label: "#42 Name the pull request",
  kind: "pullRequest",
  status: { sha: "9c2f5ae" },
};

test("a pull request keeps its number in semibold before its title in sans", async () => {
  for (const [compact, shown] of [
    [false, "#42 Name the pull request"],
    [true, "#42"],
  ] as const) {
    const { name, inside } = control(await drawn(pull, compact));
    assert.equal(name, "#42 Name the pull request, 9c2f5ae");
    assert.equal(textOf(inside, "fo-canvas-pill-name"), shown);
    assert.equal(textOf(inside, "fo-canvas-pill-number"), "#42");
    assert.doesNotMatch(inside, /fo-canvas-pill-branch/);
  }
});

test("a thread's pill shows its title and its reference, on a compact bar the title alone, and keeps every word in its name", async () => {
  const pill = {
    ...branch,
    thread: { title: "Give the cards one height", reference: "jo/lima-1a2b" },
  };
  const full = control(await drawn(pill, false));
  assert.equal(full.name, "Give the cards one height, jo/lima-1a2b, 72d6047");
  const title = "fo-canvas-pill-name fo-canvas-pill-thread";
  assert.equal(textOf(full.inside, title), "Give the cards one height");
  assert.equal(textOf(full.inside, "fo-canvas-pill-of-branch"), "jo/lima-1a2b");
  assert.doesNotMatch(full.inside, /fo-canvas-pill-glyph|mono-value/);
  const compact = control(await drawn(pill, true));
  assert.equal(compact.name, full.name);
  assert.equal(textOf(compact.inside, title), "Give the cards one height");
  assert.doesNotMatch(compact.inside, /fo-canvas-pill-of/);
});

test("a pill with no commit on the stage shows no hairline and no SHA", async () => {
  const { name, inside } = control(
    await drawn({ ...branch, status: {} }, false),
  );
  assert.equal(name, "calummoore/sydney-v1");
  assert.doesNotMatch(inside, /fo-canvas-pill-rule|mono-value/);
  assert.ok(inside.includes('class="fo-canvas-pill-chevron"'));
});

test("a name that stands in for a reference draws no glyph and reads in sans", async () => {
  const { name, inside } = control(
    await drawn({ label: "This build", status: {} }, false),
  );
  assert.equal(name, "This build");
  assert.equal(textOf(inside, "fo-canvas-pill-name"), "This build");
  assert.doesNotMatch(inside, /fo-canvas-pill-glyph|fo-canvas-pill-branch/);
});
