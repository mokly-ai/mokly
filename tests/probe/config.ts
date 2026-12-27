import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { withSetupWatch } from "../fixtures/vite_setup_watch.js";
import { htmlScreen, stylesheetConfig } from "../fixtures/vite_stylesheets.js";
import { consumer } from "../helpers/mokly_serve.js";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const W = `fs.writeFileSync(H, 'export default "h' + Date.now() + '";');`, N = `const { code: t } = await this.environment.transformRequest("/@fs/" + H);`, T = `throw new Error("broken");`;
for (const sidecars of [1, 3]) for (const [name, body] of [["writes, reads, throws", W + N + T], ["reads, writes, throws", N + W + T], ["writes, throws", W + T]] as const)
test(`${name} ${sidecars}`, { timeout: 90000 }, async (context) => {
  const logs = await fs.mkdtemp(path.join(os.tmpdir(), "probe-logs-"));
  const log = path.join(logs, "css"); await fs.writeFile(log, "");
  const config = (body: string) => `import fs from "node:fs"; const H = import.meta.dirname + "/data/helper.js";
    export default { plugins: [{ name: "n", enforce: "pre", async transform(code, id) { if (!id.includes("/site.css")) return; fs.appendFileSync(${JSON.stringify(log)}, "x"); ${body} } }] };`;
  const root = await consumer(context, { "mokly.config.json": stylesheetConfig(["src/site.css"]), "vite.config.ts": config(N + `return code + "/* " + t.length + " */";`),
    "data/helper.js": 'export default "h0";', "src/site.css": ".site { color: teal }", "src/home.screen.html": htmlScreen });
  await withSetupWatch(context, root, async ({ write }) => {
    const rows = [(await fs.readFile(log, "utf8")).length];
    await write("vite.config.ts", config(body));
    for (const ms of [2000, 5000, 5000]) { await sleep(ms); rows.push((await fs.readFile(log, "utf8")).length); }
    await write("src/home.screen.html", htmlScreen.replace("</p>", " 1</p>")); await sleep(2000); rows.push((await fs.readFile(log, "utf8")).length);
    await sleep(5000); rows.push((await fs.readFile(log, "utf8")).length);
    console.log(`${name}, sidecars=${sidecars}: ${rows.join(" ")}`);
  }, sidecars);
});
