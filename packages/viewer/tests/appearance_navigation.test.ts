import assert from "node:assert/strict";
import { test } from "node:test";

import { assertSameList } from "../../../tests/helpers/dom_assertions.js";

import { environment } from "./appearance_fixture.js";

test("a scheme in the address never sets the appearance", async (t) => {
  const chosen = await environment(t, {
    search: "?scheme=light",
    stored: "dark",
  });
  await chosen.start();
  assert.equal(chosen.theme(), "dark");
  assert.equal(chosen.select().value, "dark");
  assert.equal(chosen.stored(), "dark");
  // The address names the preview scheme alone.
  assert.equal(chosen.scheme(), "light");
  await chosen.dispose();

  const system = await environment(t, {
    search: "?scheme=light",
    systemDark: true,
  });
  await system.start();
  assert.equal(system.theme(), "auto");
  assert.equal(system.scheme(), "light");
});

test("a choice sets the previews also when its effective scheme is unchanged", async (t) => {
  const world = await environment(t, { search: "?scheme=dark" });
  await world.start();
  assert.equal(world.theme(), "auto");
  assert.equal(world.scheme(), "dark");
  await world.choose("light");
  assert.equal(world.theme(), "light");
  assert.equal(world.scheme(), "light");
});

test("a route scheme sets the previews and never the stored appearance", async (t) => {
  const world = await environment(t, { stored: "light", narrow: true });
  await world.start();
  // Each step: the route's scheme, then the preview scheme it shows. A route
  // without a scheme keeps the previews.
  for (const [route, preview] of [
    ["dark", "dark"],
    [undefined, "dark"],
    ["light", "light"],
    ["dark", "dark"],
  ] as const) {
    await world.navigate(route);
    assert.equal(world.theme(), "light", String(route));
    assert.equal(world.select().value, "light", String(route));
    assert.equal(world.scheme(), preview, String(route));
    for (const frame of world.frames())
      assert.equal(/\.dark\.html/.test(frame.src), preview === "dark");
  }
  assert.equal(world.stored(), "light");
});

test("under Auto, a system change sets the previews after a route scheme", async (t) => {
  const world = await environment(t, { systemDark: true });
  await world.start();
  await world.navigate("light");
  assert.equal(world.theme(), "auto");
  assert.equal(world.scheme(), "light");
  assert.equal(world.stored(), null);
  // A system change still sets the appearance, and with it the previews.
  await world.system(false);
  await world.system(true);
  assert.equal(world.theme(), "auto");
  assert.equal(world.scheme(), "dark");
});

test("a reader choice holds across scheme-bearing routes even without storage", async (t) => {
  for (const theme of ["light", "auto", "dark"] as const) {
    const world = await environment(t, { failStorage: true });
    await world.start();
    await world.choose(theme);
    for (const scheme of ["light", "dark", undefined] as const) {
      await world.navigate(scheme);
      assert.equal(world.theme(), theme);
    }
    await world.exit();
    assert.equal(world.theme(), theme);
    await world.dispose();
  }
});

test("React appearance changes keep one mounted frame owner", async (t) => {
  const world = await environment(t);
  await world.start();
  const frames = world.frames();
  const schemes: string[] = [];
  await world.choose("dark");
  schemes.push(world.scheme() ?? "missing");
  await world.choose("auto");
  schemes.push(world.scheme() ?? "missing");
  await world.system(true);
  schemes.push(world.scheme() ?? "missing");
  assert.deepEqual(schemes, ["dark", "light", "dark"]);
  assertSameList(world.frames(), frames);
});
