import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer, serve } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

const card = "src/card.mockup.tsx";
const page = "card/index.mobile.html";

const imported = (directory: string) =>
  component(
    `import value from "${path.posix.relative("src", directory).replace(/^(?!\.)/u, "./")}/value";`,
    "<p>{value}</p>",
  );

for (const [place, directory] of [
  ["inside", "src/shared"],
  ["outside", "shared"],
] as const)
  for (const moment of ["the start", "an edit"])
    test(`Serve publishes a file that wins a lookup ${place} the watched roots while ${moment} compiles`, async (context) => {
      const starts = moment === "the start";
      const root = await consumer(context, {
        "mokly.config.json": stylesheetConfig([]),
        "vite.config.ts": `import fs from "node:fs";
          const winner = new URL("./${directory}/value.mjs", import.meta.url);
          export default { plugins: [{ name: "other-writer", enforce: "post", transform(_code, id) {
            if (id.endsWith("/${directory}/value.js"))
              fs.writeFileSync(winner, 'export default "new";');
          } }] };`,
        [card]: starts ? imported(directory) : component("", "<p>first</p>"),
        [`${directory}/value.js`]: 'export default "old";',
      });
      await withSetupWatch(context, root, async ({ reach, write }) => {
        if (!starts) {
          await reach(page, /<p>first<\/p>/u);
          await write(card, imported(directory));
        }
        await reach(page, /<p>new<\/p>/u);
      });
    });

/** What a plugin or a build step writes into its own lookup directory in each compile. */
const writers = {
  same: 'write("generated.ts");',
  unique: "write(`log-${process.pid}-${performance.now()}.txt`);",
  hashed: `const name = \`out-\${process.pid}-\${performance.now()}.txt\`;
    const old = fs.readdirSync(directory).filter((name) => name.startsWith("out-"));
    write(name);
    for (const name of old) fs.rmSync(new URL(name, directory));`,
  temporary: 'write("draft.tmp"); fs.rmSync(new URL("draft.tmp", directory));',
};

for (const sidecars of [1, 3])
  test(`Serve does not loop when each compile writes into its lookup directories, with ${sidecars} sidecars`, async (context) => {
    const names = Object.keys(writers);
    const files = names.flatMap((name) => [
      [`modules/${name}/value.js`, `export default "${name}";`],
      [`styles/${name}/value.css`, `.${name} { color: teal }`],
    ]);
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig(["src/site.css"]),
      "vite.config.ts": `import fs from "node:fs";
        const log = (name) => fs.appendFileSync(new URL("./compiles.log", import.meta.url), name + "\\n");
        const writers = {
          ${Object.entries(writers)
            .map(([name, body]) => `${name}(directory, write) { ${body} },`)
            .join("\n")}
        };
        const run = (kind, name) => {
          const directory = new URL(\`./\${kind}/\${name}/\`, import.meta.url);
          log(\`\${kind} \${name}\`);
          writers[name](directory, (file) => fs.writeFileSync(new URL(file, directory), String(performance.now())));
        };
        export default {
          css: { postcss: { plugins: [{ postcssPlugin: "writer", OnceExit() {
            for (const name of Object.keys(writers)) run("styles", name);
          } }] } },
          plugins: [{ name: "writer", load(id) {
            const name = /\\/modules\\/(\\w+)\\/value\\.js$/u.exec(id)?.[1];
            if (name) run("modules", name);
          } }],
        };`,
      "compiles.log": "",
      [card]: component(
        names
          .map((name) => `import ${name} from "../modules/${name}/value";`)
          .join("\n"),
        `<p>{[${names.join()}].join()}</p>`,
      ),
      "src/site.css": names
        .map((name) => `@import "../styles/${name}/value";`)
        .join("\n"),
      ...Object.fromEntries(files),
    });
    const server = await serve(
      context,
      root,
      { ...process.env, MOKLY_SIDECARS: String(sidecars) },
      [],
      true,
    );
    const url = await server.ready();
    const state = async () => {
      const response = await fetch(`${url}/mokly-viewer/build.json`);
      const compiles = await fs.readFile(
        path.join(root, "compiles.log"),
        "utf8",
      );
      const counts: Record<string, number> = {};
      for (const name of compiles.trim().split("\n"))
        counts[name] = (counts[name] ?? 0) + 1;
      return { build: await response.json(), counts };
    };
    /** Serve is still when no rebuild and no compile follows for a second. */
    const still = async () => {
      let previous = await state();
      for (let checks = 0; checks < 10; checks += 1) {
        await delay(1000);
        const current = await state();
        if (JSON.stringify(current) === JSON.stringify(previous))
          return current.counts;
        previous = current;
      }
      assert.fail(`Serve still rebuilds: ${JSON.stringify(previous)}`);
    };
    const times = (kind: string, count: number) =>
      Object.fromEntries(names.map((name) => [`${kind} ${name}`, count]));
    assert.deepEqual(await still(), {
      ...times("modules", 2),
      ...times("styles", 2),
    });
    await write(root, "styles/same/value.css", ".edited { color: maroon }");
    assert.equal((await still())["styles same"], 3);
    await write(root, "modules/same/value.js", 'export default "edited";');
    assert.equal((await still())["modules same"], 3);
    assert.equal(server.output.stderr.includes("mokly/bundle-failed"), false);
    await server.close();
  });
