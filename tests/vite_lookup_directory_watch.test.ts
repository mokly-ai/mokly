import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import {
  component,
  htmlScreen,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const card = "src/card.mockup.tsx";
const page = "card/index.mobile.html";
const stylesheet = "styles/src/site.css";
const note = (edit: number) => htmlScreen.replace("</", ` note ${edit}</`);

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
        const log = new URL("./compiles.log", import.meta.url);
        const writers = {
          ${Object.entries(writers)
            .map(([name, body]) => `${name}(directory, write) { ${body} },`)
            .join("\n")}
        };
        const compile = (kind, name) => {
          const directory = new URL(\`./\${kind}/\${name}/\`, import.meta.url);
          writers[name](directory, (file) => fs.writeFileSync(new URL(file, directory), String(performance.now())));
          fs.appendFileSync(log, \`\${kind} \${name}\\n\`);
          return fs.readFileSync(log, "utf8").split(\`\${kind} \${name}\\n\`).length - 1;
        };
        export default {
          css: { postcss: { plugins: [{ postcssPlugin: "writer", OnceExit(root, { Declaration }) {
            const counts = Object.keys(writers).map((name) => compile("styles", name));
            root.first.append(new Declaration({ prop: "--compiles", value: counts.join("-") }));
          } }] } },
          plugins: [{ name: "writer", load(id) {
            const name = /\\/modules\\/(\\w+)\\/value\\.js$/u.exec(id)?.[1];
            if (name) compile("modules", name);
          } }],
        };`,
      "compiles.log": "",
      [card]: component(
        names
          .map((name) => `import ${name} from "../modules/${name}/value";`)
          .join("\n"),
        `<p>{[${names.join()}].join("-")}</p>`,
      ),
      "src/note.screen.html": note(0),
      "src/site.css": names
        .map((name) => `@import "../styles/${name}/value";`)
        .join("\n"),
      ...Object.fromEntries(files),
    });
    await withSetupWatch(
      context,
      root,
      async ({ reach, write }) => {
        await reach(stylesheet, /--compiles:\s*2-2-2-2/u);
        // A loop compiles the writers again in each rebuild before this one.
        for (const edit of [1, 2, 3]) {
          await write("src/note.screen.html", note(edit));
          await reach(
            "note/index.mobile.html",
            new RegExp(`note ${edit}`, "u"),
          );
        }
        const log = await fs.readFile(path.join(root, "compiles.log"), "utf8");
        const twice = (kind: string) =>
          names.flatMap((name) => [`${kind} ${name}`, `${kind} ${name}`]);
        assert.deepEqual(
          log.trim().split("\n").sort(),
          [...twice("modules"), ...twice("styles")].sort(),
        );
      },
      sidecars,
    );
  });
