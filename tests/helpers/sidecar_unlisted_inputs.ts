import fs from "node:fs/promises";
import path from "node:path";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";

interface ReuseFixture {
  root: string;
  params: BundleParams;
  write(name: string, contents: string): Promise<void>;
}

export interface InputCase {
  name: string;
  /** The change can name the module that a new compile selects. */
  prepare(fixture: ReuseFixture): Promise<() => Promise<string | void>>;
  module?: string;
  skip?: boolean;
}

const pnpManifest = JSON.stringify({
  dependencyTreeRoots: [],
  packageRegistryData: [
    [
      null,
      [
        [
          null,
          {
            packageLocation: "./source/",
            packageDependencies: [["chosen", "1"]],
          },
        ],
      ],
    ],
    [
      "chosen",
      [["1", { packageLocation: "./source/vendor/", packageDependencies: [] }]],
    ],
  ],
});

/** Changes that the names and links of the recorded directories do not show. */
export const unlistedCases: InputCase[] = [
  {
    name: "the folder behind a preferred link to a file",
    module: "store/item.ts",
    skip: process.platform === "win32",
    async prepare({ root, write }) {
      await write("entry.ts", "export {value} from './item';");
      await write("item.js", "exports.value='folder';");
      const target = path.join(root, "store/item.ts");
      await fs.mkdir(target, { recursive: true });
      await fs.symlink(target, path.join(root, "item.ts"));
      return async () => {
        await fs.rmdir(target);
        await write("store/item.ts", "export const value='file';");
      };
    },
  },
  ...["new", "folder replaced by a", "link that reaches a"].map(
    (kind): InputCase => ({
      name: `a ${kind} Yarn PnP manifest above sourceRoot`,
      module: "vendor/chosen.js",
      skip: kind.startsWith("link") && process.platform === "win32",
      async prepare({ root, params, write }) {
        params.sourceRoot = path.join(root, "source");
        await write("source/entry.ts", "export {value} from 'chosen';");
        await write("source/node_modules/chosen/index.js", "exports.value=1;");
        await write("source/vendor/package.json", '{"main":"chosen.js"}');
        await write("source/vendor/chosen.js", "exports.value='manifest';");
        const manifest = path.join(root, ".pnp.data.json");
        if (kind.startsWith("folder")) await fs.mkdir(manifest);
        if (kind.startsWith("link"))
          await fs.symlink(path.join(root, "state.json"), manifest);
        return async () => {
          if (kind.startsWith("folder")) await fs.rmdir(manifest);
          await write(
            kind.startsWith("link") ? "state.json" : ".pnp.data.json",
            pnpManifest,
          );
        };
      },
    }),
  ),
  {
    name: "the list permission of a parent folder",
    module: "area/kit/item.ts",
    skip: process.platform !== "linux" || process.getuid?.() === 0,
    async prepare({ root, write }) {
      const area = path.join(root, "area");
      await write("entry.ts", "export {value} from './area/kit/item.ts';");
      await write("area/kit/item.ts", "export const value='exact';");
      await fs.chmod(area, 0o111);
      return () => fs.chmod(area, 0o755);
    },
  },
  ...["parent", "extensionless parent"].map((name): InputCase => ({
    name: `another letter case of a linked ${name} folder`,
    skip: process.platform !== "linux",
    async prepare({ root, write }) {
      const file = name === "parent" ? "item.ts" : "item";
      await write("entry.ts", `export {value} from './area/kit/${file}';`);
      await write("area/kit/item.ts", "export const value='exact';");
      await write("other/item.ts", "export const value='variant';");
      return async () => {
        const variant = "\u212aIT";
        await fs.symlink(path.join(root, "other"), `${root}/area/${variant}`);
        const names: string[] = [];
        for await (const entry of await fs.opendir(path.join(root, "area")))
          names.push(entry.name);
        // esbuild keeps the last entry of each lowercase name.
        return names.at(-1) === variant ? "other/item.ts" : "area/kit/item.ts";
      };
    },
  })),
];
