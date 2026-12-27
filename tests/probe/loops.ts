import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { stylesheetConfig, htmlScreen } from "../fixtures/vite_stylesheets.js";
import { consumer, serve } from "../helpers/mokly_serve.js";

const screen = `import { value } from "local";
import { defineScreen } from "@mokly/mokly";
export default defineScreen({ path: "card", title: "card", description: "", render: () => <p>{value}</p> });`;
const L = "packages/local/layout.json", H = "data/helper.js";
const contents: Record<string, string> = {
  space: `JSON.stringify({compilerOptions:{useDefineForClassFields:true}}) + " ".repeat(n)`,
  option: `JSON.stringify({compilerOptions:{useDefineForClassFields:n%2===0}})`,
  outDir: `JSON.stringify({compilerOptions:{rootDir:"./nowhere",outDir:"./out"+n}})`,
  same: `JSON.stringify({compilerOptions:{useDefineForClassFields:true}})`,
};
interface Shape { value?: string; css?: string; sidecars?: number; entryHelper?: boolean; two?: boolean; parts?: boolean }
const nested = `const {code: text} = await this.environment.transformRequest(helper); code += " .h" + /h(\\d+)/.exec(text)[1] + " { color: red }";`;
const shapes: Record<string, Shape> = {};
for (const [k, c] of Object.entries(contents)) {
  shapes[`layout ${k} by module`] = { value: `write("${L}", ${c});` };
  shapes[`layout ${k} by css`] = { css: `write("${L}", ${c});` };
}
shapes["layout option by module, then fails on odd"] = { value: `write("${L}", ${contents.option}); if (n % 2 === 0) throw new Error("no");` };
shapes["layout option by module, 3 sidecars"] = { value: `write("${L}", ${contents.option});`, sidecars: 3 };
const W = `write("${H}", 'export default "h'+n+'";');`;
shapes["nested no write"] = { css: nested };
shapes["helper by css before nested"] = { css: W + nested };
shapes["helper by css after nested"] = { css: nested + W };
shapes["helper same bytes by css before"] = { css: `write("${H}", 'export default "h1";');` + nested };
shapes["helper by module, css nested"] = { value: W, css: nested };
shapes["helper by module and entry imports it, css nested"] = { value: W, css: nested, entryHelper: true };
shapes["helper by css before nested then fails on even"] = { css: W + nested + `if (n % 2 === 0) throw new Error("no");` };
shapes["helper by css before nested, 3 sidecars"] = { css: W + nested, sidecars: 3 };
shapes["helper by css, two calls"] = { css: W + nested + W.replace("+n+", "+n+") };
shapes["shared helper, two sheets write"] = { css: W + nested, two: true };
shapes["shared, first writes and second reads"] = { css: 'if (!id.includes("/two/")) {' + W + "}" + nested, two: true };
shapes["shared, second writes and first reads"] = { css: 'if (id.includes("/two/")) {' + W + "}" + nested, two: true };
shapes["shared, each writes its own text"] = { css: W.replace("+n+", '+(id.includes("/two/")?2:1)+') + nested, two: true };
shapes["shared, write after nested"] = { css: nested + W, two: true };
shapes["shared, module writes too"] = { value: W, css: W + nested, two: true };
shapes["shared, module writes only"] = { value: W, css: nested, two: true };
shapes["shared, 3 sidecars"] = { css: W + nested, two: true, sidecars: 3 };
const first = 'if (!id.includes("/two/")) {';
for (const sidecars of [1, 3]) {
  const at = `, ${sidecars} sidecars`;
  shapes["parts, both sheets write" + at] = { css: W + nested, parts: true, sidecars };
  shapes["parts, one sheet writes" + at] = { css: first + W + "}" + nested, parts: true, sidecars };
  shapes["parts, each writes its own text" + at] = { css: W.replace("+n+", '+(id.includes("/two/")?2:1)+') + nested, parts: true, sidecars };
  shapes["parts, module writes only" + at] = { value: W, css: nested, parts: true, sidecars };
  shapes["parts, no write" + at] = { css: nested, parts: true, sidecars };
}
shapes["shared, first writes and second reads, 3 sidecars"] = { css: first + W + "}" + nested, two: true, sidecars: 3 };
shapes["shared, module writes only, 3 sidecars"] = { value: W, css: nested, two: true, sidecars: 3 };
shapes["first writes and reads, second uses none"] = { css: first + W + nested + "}", two: true };
shapes["first reads, second writes and does not read"] = { css: first + nested + "} else {" + W + "}", two: true };
shapes["first reads, second uses none"] = { css: first + nested + "}", two: true };
const F = `if (n % 2 === 0) throw new Error("no");`, F1 = `throw new Error("always " + n);`;
for (const sidecars of [1, 3]) {
  const at = `, ${sidecars} sidecars`;
  shapes["fail: parts, css writes then fails on even" + at] = { css: W + nested + F, parts: true, sidecars };
  shapes["fail: helper by module then fails on even, css nested" + at] = { value: W + F, css: nested, sidecars };
  shapes["fail: parts, module writes then fails on even" + at] = { value: W + F, css: nested, parts: true, sidecars };
  shapes["fail: option by css then fails on even" + at] = { css: `write("${L}", ${contents.option});` + F, sidecars };
  shapes["fail: option by module then fails on even" + at] = { value: `write("${L}", JSON.stringify({compilerOptions:{jsxFragmentFactory:"p"+n}}));` + F, sidecars };
  shapes["fail: css writes then always fails after the first" + at] = { css: W + nested + "if (n > 1) " + F1, sidecars };
  shapes["fail: module writes option then always fails after the first" + at] = { value: `write("${L}", JSON.stringify({compilerOptions:{jsxFragmentFactory:"p"+n}}));` + "if (n > 1) " + F1, sidecars };
}
shapes["helper by css before nested then fails on even, 3 sidecars"] = { css: W + nested + F, sidecars: 3 };
for (const sidecars of [1, 3]) {
  shapes[`first: css reads, and writes and fails after the first, ${sidecars} sidecars`] = { css: nested + "if (n > 1) {" + W + F1 + "}", sidecars };
  shapes[`late: parts, css writes then fails on even, ${sidecars} sidecars`] = { css: W + nested + "if (n > 2 && n % 2 === 0) " + F1, parts: true, sidecars };
  shapes[`late: parts, css writes then always fails, ${sidecars} sidecars`] = { css: W + nested + "if (n > 6) " + F1, parts: true, sidecars };
  shapes[`plain: css always fails after the first, no write, ${sidecars} sidecars`] = { css: "if (n > 1) " + F1, sidecars };
  shapes[`plain: module always fails after the first, no write, ${sidecars} sidecars`] = { value: "if (n > 1) " + F1, sidecars };
}
const only = process.env.ONLY;
for (const [name, shape] of Object.entries(shapes)) {
  if (only && !new RegExp(only).test(name)) continue;
  test(name, { timeout: 120000 }, async (context) => {
    const logs = await fs.mkdtemp(path.join(os.tmpdir(), "probe-logs-"));
    context.after(() => fs.rm(logs, { recursive: true, force: true }));
    for (const f of ["value.log", "css.log", "setups.log"]) await fs.writeFile(path.join(logs, f), "");
    const root = await consumer(context, {
      "mokly.config.json": shape.parts ? JSON.stringify({ compiler: "vite", parts: ["src", "two"].map((dir) => ({ dir, roots: [{ dir: "." }], stylesheets: [{ match: "**", stylesheets: ["site.css"] }] })) }) : stylesheetConfig(shape.two ? ["src/site.css", "src/two/site.css"] : ["src/site.css"]),
      [H]: 'export default "h0";',
      "src/site.css": ".site { color: teal }", "src/two/site.css": ".two { color: teal }",
      "src/home.screen.html": htmlScreen,
      "src/card.mockup.tsx": (shape.entryHelper ? `import "../data/helper.js";\n` : "") + screen,
      ...(shape.parts && {
        "src/vite.config.ts": 'export { default } from "../vite.config.ts";',
        "two/vite.config.ts": 'export { default } from "../vite.config.ts";',
        "two/site.css": ".two { color: teal }",
        "two/other.screen.html": htmlScreen,
      }),
      "vite.config.ts": `import fs from "node:fs";
        const at = (f) => f.endsWith(".log") ? ${JSON.stringify(logs)} + "/" + f : new URL("./" + f, import.meta.url);
        fs.appendFileSync(at("setups.log"), "s");
        const write = (f, t) => fs.writeFileSync(at(f), t);
        const count = (f) => { fs.appendFileSync(at(f), "x"); return fs.readFileSync(at(f), "utf8").length; };
        const helper = "/@fs/" + import.meta.dirname + "/data/helper.js";
        export default { plugins: [{ name: "writer", enforce: "pre", async transform(code, id) {
          if (id.includes("/site.css")) { const n = count("css.log"); ${shape.css ?? ""} return code; }
          if (id.includes("/value.")) { const n = count("value.log"); ${shape.value ?? ""} }
        } }] };`,
      "packages/local/package.json": JSON.stringify({ name: "local", type: "module", exports: "./compiled/value.ts" }),
      "packages/local/tsconfig.json": '{"extends":"./layout.json"}',
      [L]: '{"compilerOptions":{"useDefineForClassFields":true}}',
      "packages/local/compiled/value.ts": "export const value: string = 'v0';",
    });
    await fs.mkdir(path.join(root, "src/node_modules"), { recursive: true });
    await fs.symlink(path.join(root, "packages/local"), path.join(root, "src/node_modules/local"), "junction");
    const server = await serve(context, root, process.env, [], true, shape.sidecars ?? 1);
    await server.ready().catch(() => undefined);
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const log = async () => (await Promise.all(["value.log", "css.log", "setups.log"].map(async (f) => (await fs.readFile(path.join(logs, f), "utf8")).length))).join("/");
    const rows: string[] = [];
    await sleep(2000); rows.push("start " + await log()); await sleep(1500); rows.push("idle " + await log());
    const edit = async (label: string, file: string, text: (n: number) => string) => {
      for (let n = 1; n <= Number(process.env.EDITS ?? 4); n++) { await fs.writeFile(path.join(root, file), text(n)); await sleep(1600); }
      rows.push(label + " " + await log());
    };
    await edit("html", "src/home.screen.html", (n) => htmlScreen.replace("</p>", ` ${n}</p>`));
    await edit("value", "packages/local/compiled/value.ts", (n) => `export const value: string = 'v${n}';`);
    await edit("css", "src/site.css", (n) => `.site { color: teal } .e${n} { color: red }`);
    for (const wait of (process.env.IDLE ?? "1500").split(",")) { await sleep(Number(wait)); rows.push("idle " + await log()); }
    console.log(`${name}: ` + rows.join(" | "));
    await server.close().catch(() => undefined);
  });
}
