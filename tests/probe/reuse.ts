import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { viteFixtureWorker } from "../fixtures/vite/support.js";
import { entry, pkg, stylesheet } from "../fixtures/vite_workspace.js";
import { layoutWorker } from "../fixtures/vite_workspace_layout.js";

const L = `${pkg}/layout.json`, H = "data/helper.js", V = `${pkg}/compiled/value.ts`;
const other = "src/other.mockup.ts", sheet2 = "src/second.css";
const opt = (d: boolean, extra: object = {}) => JSON.stringify({ compilerOptions: { useDefineForClassFields: d, ...extra } });
const V0 = (n: number) => `class Base { get value(): string { return "assigned"; } set value(_: string) {} }
class Card extends Base { value = "defined"; } export const value: string = new Card().value + ${n};`;
const seeds = Number(process.env.SEEDS ?? 20), steps = 14;
const total: Record<string, number> = { requests: 0, oldText: 0, missedFiles: 0, extraFiles: 0, digest: 0, fresh: 0, freshNoReason: 0, errorDiff: 0 };
const notes: string[] = [];
for (let seed = 1; seed <= seeds; seed++)
  test(`seed ${seed}`, async (context) => {
    let state = seed * 7919;
    const rnd = (n: number) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor((state / 2147483648) * n); };
    const f = await layoutWorker(context, "head", "./layout.json", {
      [L]: opt(true), [H]: 'export default "h0";', [V]: V0(0),
      [`${pkg}/package.json`]: JSON.stringify({ name: "local", type: "module", exports: "./compiled/value.ts" }),
      [stylesheet]: ".a { color: teal }", [sheet2]: ".b { color: teal }", [other]: `import t from "./nested.js"; export const value = t;`,
      "src/nested.js": 'export default "";',
      "vite.config.mjs": `const helper = "/@fs/" + import.meta.dirname + "/${H}"; let kept;
        export default { plugins: [{ name: "n", enforce: "pre", async transform(code, id) {
          const nested = async () => /h\\d+/.exec((await this.environment.transformRequest(helper)).code)[0];
          if (id.endsWith("/nested.js")) return "export default " + JSON.stringify(await nested());
          if (!/\\.css/.test(id)) return;
          return code + " ." + (id.includes("second") && ${seed % 2 === 0} ? kept ??= await nested() : await nested()) + " { color: red }"; } }] };`,
    });
    const w = (file: string, text: string) => fs.writeFile(path.join(f.head, file), text);
    let n = 0; let define = true;
    const edits: Array<[string, boolean, () => Promise<void>]> = [
      ["helper", true, () => w(H, `export default "h${++n}";`)],
      ["option", true, () => w(L, opt((define = !define)))],
      ["space", false, () => w(L, opt(define) + " ".repeat(++n))],
      ["outDir", false, () => w(L, opt(define, { outDir: "./o" + ++n }))],
      ["value", false, () => w(V, V0(++n))],
      ["css", false, () => w(stylesheet, `.a${++n} { color: teal }`)],
      ["css2", false, () => w(sheet2, `.b${++n} { color: teal }`)],
    ];
    const requests: Record<string, () => Promise<any>> = {
      bundle: () => f.bundle(), other: () => f.bundle(other), site: () => f.transform(), second: () => f.transform(sheet2) };
    const names = Object.keys(requests);
    const text = (r: any) => r.text ?? JSON.stringify(Object.entries(r.compiled.vite?.modules ?? r.compiled).filter(([k]) => k !== "metadataInputs")).replace(/[a-f0-9]{64}/g, "D").replace(/"invalidate":(true|false)/g, "");
    const inputs = (r: any) => r.metadataInputs ?? r.compiled.metadataInputs;
    let reason = false; const trail: string[] = [];
    for (let s = 0; s < steps; s++) {
      if (rnd(2)) { const [name, needs, run] = edits[rnd(edits.length)]!; await run(); reason ||= needs; trail.push("~" + name); }
      const name = names[rnd(names.length)]!; trail.push(name);
      let result: any;
      try { result = await requests[name]!(); }
      catch (error: any) {
        if (error.code !== "fresh-worker-required") throw error;
        total.fresh!++; if (!reason) total.freshNoReason!++;
        reason = false; trail.push("!");
        await f.worker.replaceWorker(); result = await requests[name]!();
      }
      const kept = f.worker.sidecar;
      const truthWorker = await viteFixtureWorker(context, f.head);
      const swap = f.worker; const real = Object.getOwnPropertyDescriptor(swap, "sidecar")!;
      Object.defineProperty(swap, "sidecar", { configurable: true, get: () => truthWorker.sidecar });
      const truth = await requests[name]!();
      Object.defineProperty(swap, "sidecar", real); void kept;
      await truthWorker.sidecar.call("shutdown");
      total.requests!++;
      const a = inputs(result), b = inputs(truth);
      const old = text(result) !== text(truth);
      if (old && process.env.SHOW) { const x = text(result), y = text(truth); let i = 0; while (x[i] === y[i]) i++; console.log(name, x.slice(Math.max(0, i - 150), i + 150), '\n ----', y.slice(Math.max(0, i - 150), i + 150)); }
      const missed = Object.keys(b).filter((k) => !(k in a)), extra = Object.keys(a).filter((k) => !(k in b));
      const dig = Object.keys(b).filter((k) => k in a && a[k] !== b[k]);
      if (old) total.oldText!++; if (missed.length) total.missedFiles!++; if (extra.length) total.extraFiles!++; if (dig.length) total.digest!++;
      if ((old || missed.length || extra.length || dig.length) && notes.length < 400) notes.push(`seed ${seed} [${trail.slice(-9).join(" ")}] old=${old} missed=${missed} extra=${extra} digest=${dig}`);
    }
    await f.worker.sidecar.call("shutdown");
  });
test.after(() => console.log(JSON.stringify(total) + "\n" + notes.join("\n")));
