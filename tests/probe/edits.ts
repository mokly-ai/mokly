import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { stylesheetConfig, htmlScreen } from "../fixtures/vite_stylesheets.js";
import { consumer, serve } from "../helpers/mokly_serve.js";
const L = "packages/local/layout.json";
const opt = (extra: object = {}) => JSON.stringify({ compilerOptions: { useDefineForClassFields: true, ...extra } });
const screen = `import { value } from "local"; import { defineScreen } from "@mokly/mokly";
export default defineScreen({ path: "card", title: "card", description: "", render: () => <p>{value}</p> });`;
test("edits", { timeout: 300000 }, async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig(["src/site.css"]), "setups.log": "", "compiles.log": "",
    "src/site.css": ".site { color: teal }", "src/home.screen.html": htmlScreen, "src/card.mockup.tsx": screen,
    "vite.config.ts": `import fs from "node:fs"; const at = (f) => import.meta.dirname + "/" + f;
      fs.appendFileSync(at("setups.log"), "s");
      export default { plugins: [{ name: "log", enforce: "pre", transform(_c, id) { if (id.includes("/value.")) fs.appendFileSync(at("compiles.log"), "x"); } }] };`,
    "packages/local/package.json": JSON.stringify({ name: "local", type: "module", exports: "./compiled/value.ts" }),
    "packages/local/tsconfig.json": '{"extends":"./layout.json"}', [L]: opt(),
    "packages/local/compiled/value.ts": "export const value: string = 'v0';",
  });
  await fs.mkdir(path.join(root, "src/node_modules"), { recursive: true });
  await fs.symlink(path.join(root, "packages/local"), path.join(root, "src/node_modules/local"), "junction");
  const server = await serve(context, root, process.env, [], true, 1);
  const url = await server.ready();
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const read = async (r: string) => (await fetch(`${url}/static/mokly-generated/${r}`)).text();
  const setups = async () => (await fs.readFile(path.join(root, "setups.log"), "utf8")).length;
  const gen = async () => ((await (await fetch(`${url}/mokly-viewer/index.json`)).json()) as any).live?.generation;
  const write = (f: string, t: string) => fs.writeFile(path.join(root, f), t);
  const timed = async (name: string, runs: number, edit: (n: number) => Promise<string>) => {
    const s0 = await setups(); const times: number[] = [];
    for (let n = 1; n <= runs; n++) {
      const g = await gen(); const t = Date.now(); const want = await edit(n);
      while (want ? !(await read("card/index.mobile.html")).includes(want) : (await gen()) === g) { if (Date.now() - t > 5000) { times.push(NaN); break; } await sleep(5); }
      times.push(Date.now() - t); await sleep(700);
    }
    times.sort((a, b) => a - b);
    console.log(`${name}: median ${times[Math.floor(times.length / 2)]} ms, new workers ${(await setups()) - s0} of ${runs}`);
  };
  await sleep(1500);
  await timed("source", 9, async (n) => { await write("packages/local/compiled/value.ts", `export const value: string = 'v${n}';`); return `v${n}`; });
  await timed("whitespace", 9, async (n) => { await write(L, opt() + " ".repeat(n)); return ""; });
  await timed("outDir", 9, async (n) => { await write(L, opt({ rootDir: "./nowhere", outDir: "./o" + n })); return ""; });
  const state = async () => ({ workers: await setups(), card: /<p>(.*?)<\/p>/.exec(await read("card/index.mobile.html"))?.[1] });
  console.log("before delete", await state());
  await fs.rm(path.join(root, L)); await sleep(3000);
  console.log("deleted", await state(), server.output.stderr.slice(-400));
  await write("packages/local/compiled/value.ts", "export const value: string = 'after-delete';"); await sleep(3000);
  console.log("source edit while deleted", await state(), server.output.stderr.slice(-400));
  await write(L, opt()); await sleep(3000);
  await write("packages/local/compiled/value.ts", "export const value: string = 'after-restore';"); await sleep(3000);
  console.log("restored", await state());
  await write("packages/local/tsconfig.json", '{"extends":"./missing.json"}'); await sleep(3000);
  console.log("extends absent file", await state(), server.output.stderr.slice(-400));
  await write("packages/local/tsconfig.json", '{"extends":"./layout.json"}'); await sleep(3000);
  await write("packages/local/compiled/value.ts", "export const value: string = 'end';"); await sleep(3000);
  console.log("end", await state());
  await server.close().catch(() => undefined);
});
