import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  viteFailure,
  viteSetupFailure,
  viteStylesheetFailure,
} from "../packages/mokly/src/sidecar/vite-errors.js";
import { viteCss, viteUrl } from "../packages/mokly/src/sidecar/vite-urls.js";

test("Vite stylesheet diagnostics omit positions outside the repository or in a virtual module", () => {
  const sourceRoot = path.resolve("repository");
  const dependency = path.resolve(
    "installation/node_modules/palette/theme.css",
  );
  const virtual = viteUrl(viteCss(path.join(sourceRoot, "src/theme.css")));
  const paths = {
    sourceRoot,
    name: (file: string) =>
      file === dependency ? "node_modules/palette/theme.css" : "src/theme.css",
  };
  const messages = [dependency, virtual].map((file) => {
    const error = Object.assign(new Error("cannot transform"), {
      loc: { file, line: 2, column: 4 },
    });
    return viteStylesheetFailure(error, paths, "src/site.scss").message;
  });
  const message =
    "Vite plugin vite failed for src/site.scss: cannot transform; fix the Vite setup or the stylesheet";
  assert.deepEqual(messages, [message, message]);
});

test("Vite diagnostics keep each path whole and name a joined path apart", () => {
  const sourceRoot = path.resolve("repository");
  const paths = {
    sourceRoot,
    name(file: string) {
      const name = path.relative(sourceRoot, file).split(path.sep).join("/");
      if (name.startsWith("..")) throw new Error("outside sourceRoot");
      return name;
    },
  };
  const inside = (...parts: string[]) => path.join(sourceRoot, ...parts);
  const outside = path.resolve("elsewhere", "secret.json");
  const cases = [
    [
      `at ${inside("app", "(marketing)", "page.tsx")}:3:7`,
      "at app/(marketing)/page.tsx:3:7",
    ],
    [
      `at (${inside("app", "([[...slug]])", "page.tsx")}:3:7)`,
      "at (app/([[...slug]])/page.tsx:3:7)",
    ],
    [`[${inside("src", "a.ts")}] failed`, "[src/a.ts] failed"],
    [
      `path ${inside("src", "lib")}:${outside}|${inside("src", "a.ts")}`,
      "path src/lib:secret.json|src/a.ts",
    ],
    [`${inside("src", "(C:/opt/secret")} failed`, "src/(secret failed"],
    [
      String.raw`${inside("src", "a.ts")}|\\münchen\share\key.json \\d+`,
      String.raw`src/a.ts|key.json \\d+`,
    ],
    ["at /@fs/C:/project/page.ts:3:7", "at page.ts:3:7"],
    [`${path.resolve("/", "[x]", "key.json")} failed`, "key.json failed"],
    [`${inside("src")}${path.sep} is missing`, "src/ is missing"],
    [`${sourceRoot}${path.sep} is missing`, "./ is missing"],
  ] as const;
  for (const [input, expected] of cases)
    assert.equal(
      viteStylesheetFailure(new Error(input), paths, "src/site.scss").message,
      `Vite plugin vite failed for src/site.scss: ${expected}; fix the Vite setup or the stylesheet`,
    );
});

test("Vite diagnostics keep closing tags and web links, and name the paths of a folder with a space", () => {
  const home = path.resolve("alice smith");
  const sourceRoot = path.join(home, "project");
  const paths = {
    sourceRoot,
    repositoryRoots: [home],
    name(file: string) {
      const name = path.relative(sourceRoot, file).split(path.sep).join("/");
      if (name.startsWith("..")) throw new Error("outside sourceRoot");
      return name;
    },
  };
  const source = path.join(sourceRoot, "src", "a.ts");
  const route = `/@fs/${source.replaceAll("\\", "/").replace(/^\//, "")}`;
  const outside = path.resolve("My Tools", "x.json");
  const cases = [
    [
      "Expected </div> but found </motion.div> for <motion.div>",
      "Expected </div> but found </motion.div> for <motion.div>",
    ],
    ["Could not open </key.pem>", "Could not open <key.pem>"],
    ["Invalid token \\U0000A0A0", "Invalid token \\U0000A0A0"],
    [`${home}[draft]/src/b.ts`, "b.ts"],
    [`${home}:draft/src/b.ts`, "b.ts"],
    ["See http:///opt/private/key.json", "See http:key.json"],
    ["See http://localhost/base/@fs/opt/private/key.json", "See http:key.json"],
    [`Cannot find module '${outside}'`, "Cannot find module 'x.json'"],
    [
      `Cannot find module '${source} ${path.resolve("private", "b.ts")}'`,
      "Cannot find module 'src/a.ts b.ts'",
    ],
    [
      `See https://user:secret,1@vite.dev/config/ and http://user:secret@localhost${route}`,
      "See https://vite.dev/config/ and http://localhost/@fs/src/a.ts",
    ],
    [`Transform failed in ${source}:3:7`, "Transform failed in src/a.ts:3:7"],
    [`"${source}" from ${home}${path.sep}x.json`, '"src/a.ts" from x.json'],
    [`Transform failed in ${route}`, "Transform failed in src/a.ts"],
    [
      `See http://localhost:5173${route} and https://vite.dev/config/#base`,
      "See http://localhost:5173/@fs/src/a.ts and https://vite.dev/config/#base",
    ],
    [
      `ENOENT: no such file or directory, open '${outside}'`,
      "ENOENT: no such file or directory, open 'x.json'",
    ],
    ["Failed: '/usr/bin/node src/index.js'", "Failed: 'node src/index.js'"],
    ["Received file:///opt/a%ZZ.ts", "Received a%ZZ.ts"],
    ["import '@/components/x'", "import '@/components/x'"],
  ] as const;
  for (const [input, expected] of cases)
    assert.equal(
      viteStylesheetFailure(new Error(input), paths, "src/site.scss").message,
      `Vite plugin vite failed for src/site.scss: ${expected}; fix the Vite setup or the stylesheet`,
    );
});

test("a failure of a setup from the repository root, such as a Storybook folder there, names the root", () => {
  const root = path.resolve("repository");
  assert.equal(
    viteSetupFailure(new Error("invalid"), { name: () => "" }, root).message,
    ".: vite: invalid",
  );
});

test("a Vite diagnostic shows the message of a plain object that a plugin reports", () => {
  const paths = { sourceRoot: path.resolve("repository"), name: () => "a.ts" };
  const unreadable = {
    get message() {
      throw new Error("no message");
    },
  };
  for (const [error, message] of [
    [{ plugin: "lab", message: "cannot read" }, "lab: cannot read"],
    [{ plugin: "lab", message: 1 }, "lab: [object Object]"],
    [unreadable, "vite: Unknown error"],
  ] as const)
    assert.equal(
      viteFailure(error, paths, path.resolve("a.ts")).message,
      `a.ts: ${message}`,
    );
  assert.equal(
    viteStylesheetFailure({ message: "cannot read" }, paths, "a.css").message,
    "Vite plugin vite failed for a.css: cannot read; fix the Vite setup or the stylesheet",
  );
});

test("a Vite message names only Mokly's virtual entry the entry module", () => {
  const paths = { name: () => "src/a.ts" };
  assert.equal(
    viteFailure(
      new Error("[\0mokly-entry] and \0mokly-entry: and \0mokly-entry-2"),
      paths,
      path.resolve("src/a.ts"),
    ).message,
    "src/a.ts: vite: [entry module and entry module and virtual module",
  );
});

test("a Vite message labels a virtual id whose NUL character is escaped", () => {
  const paths = {
    name(): string {
      throw new Error("outside sourceRoot");
    },
  };
  const labels = [
    [String.raw`Received '\x00virtual:missing'`, "Received 'virtual module'"],
    [
      String.raw`Received '\x00/home/user/icons.ts?commonjs'`,
      "Received 'virtual module'",
    ],
    [
      String.raw`{"id":"\0mokly-entry"} and "\0icons:close" and "\u0000icons"`,
      '{"id":"entry module"} and "virtual module" and "virtual module"',
    ],
    [
      String.raw`(\x00virtual:missing) and C:\app\dir(\x00repo)\private\key.json`,
      "(virtual module) and key.json",
    ],
    [
      String.raw`Received \x00icons()C:/app\private\key.json`,
      "Received virtual modulekey.json",
    ],
    [
      String.raw`[\x00virtual:missing] and '\x00cache:/app(x)routes/private/key.json'`,
      "[virtual module] and 'virtual module:key.json'",
    ],
    ...[
      String.raw`content: "\00a0" "\0a0text" "\0Atext" "\00a0Price:"`,
      String.raw`from \x00-\x1f in [^\x00AB-Z] at src\0pages\a.ts`,
    ].map((text) => [text, text]),
  ] as const;
  for (const [input, expected] of labels)
    assert.equal(
      viteFailure(new Error(input), paths, path.resolve("src/a.ts")).message,
      `a.ts: vite: ${expected}`,
    );
});
