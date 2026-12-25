import fs from "node:fs";
import path from "node:path";

import type { Plugin } from "vite";

import { viteStylesheet } from "./vite-css-paths.js";

type Transform = Exclude<
  NonNullable<Plugin["transform"]>,
  { handler: unknown }
>;

const comment = /\/\*[\s\S]*?\*\//g;
const rootedImport =
  /@import\s*(?:url\(\s*)?(?:"(\/[^"]+)"|'(\/[^']+)'|(\/[^\s"')]+))/gi;

/**
 * Report each public file that the lightningcss transformer imports. Vite
 * reports such a file with PostCSS, but its lightningcss resolver returns the
 * file without a report. So read the imports of the stylesheet, of each
 * stylesheet that Vite reports, and of each public file.
 */
export function reportPublicImports(transform: Transform): Transform {
  return async function (code, id, options) {
    const { css, publicDir } = this.environment.getTopLevelConfig();
    if (css.transformer !== "lightningcss" || !publicDir)
      return transform.call(this, code, id, options);
    const watch = this.addWatchFile;
    const sources = new Set<string>();
    this.addWatchFile = (file) => {
      if (viteStylesheet(file)) sources.add(path.normalize(file));
      watch.call(this, file);
    };
    try {
      const result = await transform.call(this, code, id, options);
      const report = (text: string) => {
        for (const file of publicImports(text, publicDir)) {
          if (!sources.has(file)) watch.call(this, file);
          sources.add(file);
        }
      };
      report(code);
      // The loop also reaches each file that it adds.
      for (const file of sources) report(source(file));
      return result;
    } finally {
      this.addWatchFile = watch;
    }
  };
}

/** The files of the public directory that Vite selects for the imports. */
function* publicImports(text: string, publicDir: string): Generator<string> {
  for (const [, ...names] of text.replace(comment, "").matchAll(rootedImport)) {
    const name = names.join("").replace(/[?#].*$/, "");
    const file = path.join(publicDir, name);
    if (
      path.posix.normalize(name) === name &&
      fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    )
      yield file;
  }
}

function source(file: string): string {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}
