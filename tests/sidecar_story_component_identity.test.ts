import assert from "node:assert/strict";
import test from "node:test";

import {
  assertedDefault,
  factoryClassComponents,
  factoryClassScreen,
  factoryNames,
  identityComponents,
  identityNames,
  identityScreen,
} from "./fixtures/sidecar/story-component-identity.js";
import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} keeps component bindings, statics, and ordinary calls`, async (context) => {
    const names = identityNames
      .filter((name) => name !== "Cycle")
      .map((name) => (name === "Default" ? "default as Default" : name));
    const fixture = await storyUseFixture(context, {
      "asserted-default.ts": assertedDefault,
      "components.tsx": identityComponents,
      "barrel.ts": `export { ${[...names, ...factoryNames.filter((name) => name !== "AssertedDefault")].join(", ")} } from "./components.js";
                    export { default as AssertedDefault } from "./asserted-default.js";
                    export { Cycle } from "./cycle.js";`,
      "cycle.tsx": `import { early } from "./cycle-read.js";
                    export function Cycle() { return <b>cycle</b>; }
                    export function seesSame() { return early === Cycle; }`,
      "cycle-read.ts": `import { Cycle } from "./cycle.js";
                        export const early = Cycle;`,
      "screen.mockup.tsx": identityScreen,
      ...storyMetas("./barrel.js", [...identityNames, ...factoryNames]),
    });
    const plain = await (await fixture.compile(vite, false)).screen();
    const recorded = await fixture.compile(vite);
    const result = await recorded.screen();
    assert.match(plain.html, /data-identity="true"/u);
    assert.match(plain.html, /data-statics="Changed,5,2"/u);
    assert.match(plain.html, /data-utility="19,2,true,8,1,tag:6:1"/u);
    for (const { html } of [plain, result]) {
      assert.equal(
        /data-factory="([^"]*)"/u.exec(html)?.[1],
        "true,method,derived,bound,legacy,0,item,symbol",
      );
      assert.equal(
        /data-factory-identity="([^"]*)"/u.exec(html)?.[1],
        "true,original receiver,derived receiver,true",
      );
    }
    await context.test(
      "factory and asserted bindings survive a parent's type filter",
      () => {
        assert.equal(
          withoutUsageMarkers(result.html).match(
            /<section>.*<\/section>/u,
          )?.[0],
          "<section><b>let</b><b>var</b><b>asserted</b><b>asserted forward</b><b>asserted class</b><b>reassigned</b><b>assigned literal</b><b>saved literal</b><b>asserted default</b></section>",
        );
        assert.deepEqual(
          result.instances
            .slice(identityNames.length)
            .map(({ componentPath }) => componentPath),
          factoryNames,
        );
      },
    );
    assert.equal(withoutUsageMarkers(result.html), plain.html);
    assert.deepEqual(
      result.instances.map(({ componentPath }) => componentPath),
      [...identityNames, ...factoryNames],
    );
    assert.deepEqual(await (await recorded.restore()).screen(), result);
  });

  test(`${vite ? "Vite" : "esbuild"} uses the original base of a factory React class`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "components.tsx": factoryClassComponents,
      "screen.mockup.tsx": factoryClassScreen,
      ...storyMetas("./components.js", ["FactoryBase", "FactorySubclass"]),
    });
    const recorded = await fixture.compile(vite);
    await context.test(
      "direct uses keep the stand-in and support instanceof",
      async () => {
        const direct = await recorded.screen();
        assert.equal(
          withoutUsageMarkers(direct.html),
          '<section data-class-identity="true,true"><b>base:3</b></section>',
        );
        assert.deepEqual(
          direct.instances.map(({ componentPath }) => componentPath),
          ["FactoryBase"],
        );
      },
    );
    await context.test(
      "a subclass renders with inherited methods and statics",
      async () => {
        const derived = await recorded.screen({ derived: true });
        assert.equal(withoutUsageMarkers(derived.html), "<b>sub:base:3</b>");
        assert.deepEqual(
          derived.instances.map(({ componentPath }) => componentPath),
          ["FactorySubclass"],
        );
      },
    );
  });
}
