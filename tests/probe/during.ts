import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { withSetupWatch } from "../fixtures/vite_setup_watch.js";
import { component, htmlScreen, stylesheetConfig } from "../fixtures/vite_stylesheets.js";
import { consumer } from "../helpers/mokly_serve.js";
const options = (d: boolean) => JSON.stringify({ compilerOptions: { useDefineForClassFields: d } });
const value = `class Base { get value(): string { return "assigned"; } set value(_: string) {} }
class Card extends Base { value = "defined"; }
export const value = new Card().value;`;
const L = "packages/local/layout.json", H = "data/helper.js";
const helper = (t: string) => `export default "text-${t}";`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Case = { kind: "option" | "helper"; when: "start" | "edit" | "after css edits" | "bundle"; kept?: boolean; two?: boolean; first?: string };
const cases: Record<string, Case> = {
  "option at start": { kind: "option", when: "start" },
  "option in edit": { kind: "option", when: "edit" },
  "helper at start": { kind: "helper", when: "start" },
  "helper in edit": { kind: "helper", when: "edit" },
  "helper after css edits": { kind: "helper", when: "after css edits" },
  "helper kept, at start": { kind: "helper", when: "start", kept: true },
  "helper kept, after css edits": { kind: "helper", when: "after css edits", kept: true },
  "helper two sheets, at start": { kind: "helper", when: "start", two: true },
  "helper two sheets, after css edits": { kind: "helper", when: "after css edits", two: true },
  "helper saved in bundle": { kind: "helper", when: "bundle" },
  "helper saved in bundle, kept": { kind: "helper", when: "bundle", kept: true },
};
for (const sidecars of [1, 3]) for (const [name, { kind, when, kept, two }] of Object.entries(cases)) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(`${name} ${sidecars}`)) continue;
  test(`${name} ${sidecars}`, { timeout: 90000 }, async (context) => {
    const inModule = kind === "option" || when === "bundle";
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig(two ? ["src/site.css", "src/two/site.css"] : ["src/site.css"]),
      "vite.config.ts": `import fs from "node:fs";
        const at = (f) => import.meta.dirname + "/" + f;
        fs.appendFileSync(at("setups.log"), "s"); let kept;
        const gate = async () => { while (fs.existsSync(at("gate"))) { fs.writeFileSync(at("waiting"), ""); await new Promise((r) => setTimeout(r, 20)); } };
        export default { plugins: [
          { name: "css", enforce: "pre", async transform(code, id) { if (id.includes("/site.css")) {
            const nested = async () => /text-\\w+/.exec((await this.environment.transformRequest("/@fs/" + at("${H}"))).code)[0];
            const text = ${kept ? "kept ??= await nested()" : "await nested()"};
            if (${!inModule}) await gate(); return code + " ." + text + " { color: red }"; } } },
          { name: "module", enforce: "post", async transform(code, id) { if (id.includes("/value.ts") && ${inModule}) await gate(); } }] };`,
      "setups.log": "", [H]: helper("first"), "src/site.css": ".site { color: teal }", "src/two/site.css": ".two { color: teal }", "src/home.screen.html": htmlScreen,
      "src/card.mockup.tsx": component('import { value } from "local";', "<p>{value}</p>"),
      ...(when === "start" && { gate: "" }),
      "packages/local/package.json": '{"name":"local","type":"module","exports":"./value.ts"}',
      "packages/local/tsconfig.json": '{"extends":"./layout.json"}', [L]: options(true), "packages/local/value.ts": value,
    });
    await fs.mkdir(path.join(root, "src/node_modules")); await fs.symlink(path.join(root, "packages/local"), path.join(root, "src/node_modules/local"), "junction");
    const at = (f: string) => path.join(root, f);
    const setups = async () => (await fs.readFile(at("setups.log"), "utf8")).length;
    const save = async () => {
      while (!(await fs.stat(at("waiting")).catch(() => undefined))) await sleep(20);
      await sleep(100);
      await fs.writeFile(at(kind === "option" ? L : H), kind === "option" ? options(false) : helper("second"));
      await sleep(100); await fs.rm(at("gate"));
    };
    const saved = when === "start" ? save() : undefined;
    await withSetupWatch(context, root, async ({ read, write }: any) => {
      const page = async () => { if (kind === "option") return /(defined|assigned)/.exec(await read("card/index.mobile.html"))?.[1];
        return (await Promise.all((two ? ["src/site.css", "src/two/site.css"] : ["src/site.css"]).map(async (f) => /text-\w+/.exec(await read(`styles/${f}`))?.[0]))).join(); };
      const rows: string[] = [];
      if (saved) await saved; else {
        if (when === "after css edits") for (const n of [1, 2]) { await write("src/site.css", `.site { color: teal } .edit${n} { color: navy }`); await sleep(1500); }
        rows.push(`before ${await page()} ${await setups()}`);
        await write("gate", "");
        if (inModule) await write("packages/local/value.ts", value + "\n// edit"); else await write("src/site.css", ".site { color: teal } .edit9 { color: navy }");
        await save();
      }
      for (const wait of [2000, 3000]) { await sleep(wait); rows.push(`+${wait} ${await page()} ${await setups()}`); }
      for (const n of [1, 2]) await write("src/home.screen.html", htmlScreen.replace("</p>", ` ${n}</p>`)), await sleep(1500);
      rows.push(`page edits ${await page()} ${await setups()}`);
      console.log(`${name}, sidecars=${sidecars}: ` + rows.join(" | "));
    }, sidecars);
  });
}
