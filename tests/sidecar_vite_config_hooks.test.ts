import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import {
  config,
  late,
  lateModules,
  navy,
  transform,
} from "./fixtures/vite_late_modules.js";
import { installPackage } from "./helpers/installed_package.js";
import { nativeRoot, write } from "./helpers/native_resolution.js";

/**
 * A hook that answers each name with "virtual" and the file `tools/pick.cjs`. It keeps what it gets.
 * `file` gives the address of the answer.
 */
const hook = (file: string) => `
  const asked = (globalThis.asked ??= []);
  registerHooks({
    resolve(name, context, next) {
      if (!/^virtual|^vite-module|\\/pick\\.cjs$/.test(name)) return next(name, context);
      asked.push([name, context.parentURL].map((url) => url.split("/").at(-1)).join(" from "));
      if (name === "virtual-source") return { url: ${file}.replace("late.cjs", "none.mjs"), shortCircuit: true };
      if (name === "virtual-package") return next("hooked-" + process.env.SIDE, { ...context, conditions: [...context.conditions, "chosen"] });
      return { url: ${file}, format: "commonjs", shortCircuit: true };
    },
    load: (url, context, next) => url.endsWith("/none.mjs")
      ? { format: "module", source: 'export const color = "source";', shortCircuit: true }
      : next(url, context),
  });`;

const joined = (...values: string[]) =>
  transform(`[${values.join(", ")}].join(" ")`);

const imported = (name: string) => `(await import(${name})).default.color`;
const computed = (name: string) => imported(`[${JSON.stringify(name)}][0]`);

/** A fixture whose hook runs before Mokly and answers with the late file of the working tree. */
async function preloaded(
  context: TestContext,
  side: "head" | "base",
  vite: string,
) {
  const own = await nativeRoot(context);
  const preload = path.join(own, "hooks.mjs");
  await write(
    preload,
    `import fs from "node:fs";
     import { registerHooks } from "node:module";
     ${hook('fs.readFileSync(import.meta.dirname + "/late.txt", "utf8")')}`,
  );
  const fixture = await lateModules(
    context,
    { "vite.config.mjs": vite, [late]: navy },
    side,
    {
      ...process.env,
      NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
      SIDE: side,
    },
  );
  const file = path.join(fixture.dependencies, late);
  await write(path.join(own, "late.txt"), pathToFileURL(file).href);
  if (side === "base") await write(file, 'exports.color = "maroon";');
  return fixture;
}

test("a hook of a Vite config gets each import of the config as its author wrote it", async (context) => {
  const names = ["virtual-computed", "virtual-literal", "virtual-inner"];
  const { bundle, digest, render, shutdown } = await lateModules(context, {
    "vite.config.mjs": `import { registerHooks } from "node:module";
      import { inner } from "./tools/inner.mjs";
      ${config(
        joined(
          computed(names[0]!),
          imported(JSON.stringify(names[1])),
          "await inner()",
          imported('new URL("./tools/pick.cjs", import.meta.url).href'),
          'asked.join(", ")',
        ),
        hook(`new URL("./${late}", import.meta.url).href`),
      )}`,
    "tools/inner.mjs": `export const inner = async () => ${imported(JSON.stringify(names[2]))};`,
    "tools/pick.cjs": 'exports.color = "maroon";',
    [late]: navy,
  });
  const built = await bundle();
  const { html } = await render(built);
  const asked = [
    "virtual-computed from vite.config.mjs",
    "virtual-literal from vite.config.mjs",
    "virtual-inner from inner.mjs",
    "pick.cjs from vite.config.mjs",
  ];
  assert.ok(
    html?.includes(`<body>navy navy navy navy ${asked.join(", ")}</body>`),
    html ?? "",
  );
  assert.equal(built.compiled.metadataInputs[late], await digest(late));
  await shutdown();
});

for (const side of ["head", "base"] as const)
  test(`an older hook of the project answers each request of a Vite config on the ${side}`, async (context) => {
    const { dependencies, render, compile, shutdown } = await preloaded(
      context,
      side,
      `import colors from "virtual-static"; ${config(
        joined(
          "colors.color",
          'load("virtual-required").color',
          '(await import("virtual-source")).color',
          'load("virtual-package").color',
          'globalThis.asked.join(", ")',
        ),
      )}`,
    );
    await installPackage(context, dependencies, `hooked-${side}`, {
      "package.json":
        '{ "exports": { "chosen": "./chosen.js", "default": "./index.js" } }',
      "chosen.js": 'exports.color = "chosen";',
      "index.js": 'exports.color = "index";',
    });
    const { html } = await render(await compile());
    assert.match(html!, /<body>navy navy source chosen /);
    assert.doesNotMatch(html!, /vite-module|package\.json/);
    await shutdown();
  });

test("a hook of a CommonJS Vite config answers each request of the config", async (context) => {
  const { render, compile, shutdown } = await lateModules(context, {
    "vite.config.cjs": `const { registerHooks } = require("node:module");
      const { pathToFileURL } = require("node:url");
      ${hook(`pathToFileURL(__dirname + "/${late}").href`)}
      const __moklyViteImport = "late";
      module.exports = { plugins: [{ name: __moklyViteImport, enforce: "pre", ${joined(
        'require("virtual-required").color',
        imported('"virtual-literal"'),
        'asked.join(", ")',
      )} }] };`,
    [late]: navy,
  });
  const { html } = await render(await compile());
  const asked = ["virtual-required", "virtual-literal"].map(
    (name) => `${name} from vite.config.cjs`,
  );
  assert.ok(
    html?.includes(`<body>navy navy ${asked.join(", ")}</body>`),
    html ?? "",
  );
  await shutdown();
});

test("each lookup of a base config takes the package of the installation", async (context) => {
  const { dependencies, root, compile, render, shutdown } = await lateModules(
    context,
    {
      "vite.config.mjs": config(
        joined(
          'load("copied").color',
          'load(load.resolve("copied")).color',
          computed("copied"),
        ),
      ),
    },
    "base",
    // An `import` then has this condition too, but not as its first one.
    { ...process.env, NODE_OPTIONS: "--conditions=require" },
  );
  await installPackage(context, dependencies, "copied", {
    "package.json": "{}",
    "index.js": navy,
  });
  const above = path.join(path.dirname(root), "node_modules/copied/index.js");
  await write(above, 'exports.color = "maroon";');
  const { html } = await render(await compile());
  assert.match(html!, /<body>navy navy navy</);
  await shutdown();
});

test("a base gets its own file when a hook of its config names one of the working tree", async (context) => {
  const address = path.join(await nativeRoot(context), "late.txt");
  const { dependencies, bundle, render, digest, shutdown } = await lateModules(
    context,
    {
      "vite.config.mjs": `import { registerHooks } from "node:module";
        ${config(
          joined(
            imported('"virtual-imported"'),
            computed("virtual-computed"),
            'load("virtual-required").color',
          ),
          hook('fs.readFileSync(process.env.ADDRESS, "utf8")'),
        )}`,
      [late]: navy,
    },
    "base",
    { ...process.env, ADDRESS: address },
  );
  const file = path.join(dependencies, late);
  await write(file, 'exports.color = "maroon";');
  await write(address, pathToFileURL(file).href);
  const built = await bundle();
  const { html } = await render(built);
  assert.match(html!, /<body>navy navy navy</);
  assert.equal(built.compiled.metadataInputs[late], await digest(late));
  await shutdown();
});

/** Registers a loader and a load hook that both edit the late file, and then imports that file. */
const editedLate = (folder: string) => `
  register("${folder}tools/loader.mjs", import.meta.url);
  registerHooks({ load(url, context, next) {
    const loaded = next(url, context); ${edited("sync", "navy")} } });
  const { color } = await import(["${folder}${late}"][0]);`;

const edited = (from: string, to: string) => `
  if (!url.endsWith("/${late}")) return loaded;
  const source = String(loaded.source ?? fs.readFileSync(new URL(url), "utf8"));
  return { format: "commonjs", source: source.replace("${from}", "${to}"), shortCircuit: true };`;

const hookImport = 'import { register, registerHooks } from "node:module";';

for (const [name, sources] of Object.entries({
  config: {
    "vite.config.mjs": `${hookImport}
      ${config(transform("color"), editedLate("./"))}`,
  },
  // Node imports this module, so Mokly does not see its imports before they run.
  "module that a config imports": {
    "vite.config.mjs": config(
      transform("color"),
      'const { color } = await import(new URL("./tools/setup.mjs", import.meta.url).href);',
    ),
    "tools/setup.mjs": `${hookImport} import fs from "node:fs";
      ${editedLate("../")} export { color };`,
  },
}))
  test(`a module of a base finds its packages when a hook of a ${name} gives its source`, async (context) => {
    const { dependencies, compile, render, shutdown } = await lateModules(
      context,
      {
        ...sources,
        "tools/loader.mjs": `import fs from "node:fs";
        export async function load(url, context, next) {
          const loaded = await next(url, context); ${edited("async", "green")} }`,
        [late]: 'exports.color = "sync async " + require("copied").color;',
      },
      "base",
    );
    await installPackage(context, dependencies, "copied", {
      "package.json": "{}",
      "index.js": navy,
    });
    const { html } = await render(await compile());
    assert.match(html!, /<body>navy green navy</);
    await shutdown();
  });

test("each answer of a hook that a config uses while it loads is an input of the setup", async (context) => {
  const required = "tools/required.cjs";
  const answer = `new URL(name === "virtual-required" ? "./${required}" : "./${late}", import.meta.url).href`;
  const { compile, render, replaceWorker, shutdown, write } = await lateModules(
    context,
    {
      "vite.config.mjs": `import { registerHooks } from "node:module";
        ${config(
          joined("imported", "required"),
          `${hook(answer)}
           const imported = ${imported('/* @vite-ignore */ "virtual-imported"')};
           const required = load("virtual-required").color;`,
        )}`,
      [late]: navy,
      [required]: navy,
    },
  );
  const digests = new Set<string | undefined>();
  const build = async (colors: string) => {
    const bundle = await compile();
    assert.match((await render(bundle)).html!, new RegExp(`<body>${colors}<`));
    digests.add(bundle.compiled.vite?.setupDigest);
  };
  await build("navy navy");
  for (const [file, colors] of [
    [late, "maroon navy"],
    [required, "maroon maroon"],
  ] as const) {
    await write(file, 'exports.color = "maroon";');
    await replaceWorker();
    await build(colors);
  }
  assert.equal(digests.size, 3);
  await shutdown();
});
