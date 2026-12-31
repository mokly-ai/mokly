import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import type { LoadHookSync } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { inside } from "./path-scope.js";
import { mixedLoadHooksSupported } from "./postcss-loader-options.js";
import { filename } from "./postcss-read-options.js";
import { resolveStorybookNextIo } from "./storybook-vite-next-io.js";
import { nativeRequire } from "./vite-node-files.js";

let installed = false;
const configuredCaches = new Set<string>();

/** Install the I/O policy before any request can load Storybook in this thread. */
export function withStorybookIo<T>(run: () => T): T {
  if (!installed) installHooks();
  return run();
}

function installHooks(): void {
  installed = true;
  registerHooks({ resolve: resolveStorybookNextIo, load: loadStorybookModule });
  const ignoreCacheWrite =
    (write: (...args: never[]) => unknown, empty?: Promise<void>) =>
    (...args: unknown[]): unknown =>
      storybookCachePath(args[0]) ? empty : Reflect.apply(write, fs, args);
  Object.defineProperties(fs, {
    mkdirSync: { value: ignoreCacheWrite(fs.mkdirSync) },
    rmSync: { value: ignoreCacheWrite(fs.rmSync) },
    writeFileSync: { value: ignoreCacheWrite(fs.writeFileSync) },
  });
  const done = Promise.resolve();
  Object.defineProperties(fs.promises, {
    mkdir: { value: ignoreCacheWrite(fs.promises.mkdir, done) },
    rm: { value: ignoreCacheWrite(fs.promises.rm, done) },
    writeFile: { value: ignoreCacheWrite(fs.promises.writeFile, done) },
  });
  syncBuiltinESMExports();
}

const originalModule = "mokly-original";
const node22 = process.versions.node.startsWith("22.");

const loadStorybookModule: LoadHookSync = (url, context, next) => {
  if (!url.startsWith("file:")) return next(url, context);
  const original = new URL(url);
  if (original.searchParams.has(originalModule)) return next(url, context);
  const filename = fileURLToPath(original).split(path.sep).join("/");
  original.searchParams.set(originalModule, "");
  const source = storybookModuleSource(
    filename,
    JSON.stringify(original.href),
    url,
  );
  if (source) return { format: "module", source, shortCircuit: true };
  let loaded: ReturnType<LoadHookSync>;
  try {
    loaded = next(url, context);
  } catch (error) {
    // An asynchronous loader can leave CommonJS source for Node to read.
    if (
      mixedLoadHooksSupported ||
      (context.format != null && context.format !== "commonjs") ||
      !(error instanceof Error) ||
      !("code" in error) ||
      error.code !== "ERR_INVALID_RETURN_PROPERTY_VALUE" ||
      !/"source" from the "load" hook but got (?:null|undefined)\.$/.test(
        error.message,
      )
    )
      throw error;
    loaded = nativeRequire(url, context, {
      format: "commonjs",
      source: fs.readFileSync(new URL(url), "utf8"),
      shortCircuit: true,
    });
  }
  // The hooks of Vite do this in the other releases, for the modules of Vite only.
  return node22 ? nativeRequire(url, context, loaded) : loaded;
};

function storybookModuleSource(
  filename: string,
  original: string,
  url: string,
): string | undefined {
  const adapters = JSON.stringify(
    new URL("./storybook-vite-adapters.js", import.meta.url).href,
  );
  let body: string;
  if (filename.endsWith("/storybook/dist/telemetry/index.js")) {
    body = `
      import { setTelemetryEnabled as set } from ${original};
      void set(false);
      export async function telemetry() {}
      export function setTelemetryEnabled() { return set(false); }
    `;
  } else if (filename.endsWith("/@storybook/nextjs-vite/dist/preset.js")) {
    body = `
      import { viteFinal as original } from ${original};
      import { withNextPostcss } from ${adapters};
      export function viteFinal(config, options) {
        return withNextPostcss(config, (input) => original.call(this, input, options));
      }
    `;
  } else if (
    filename.endsWith("/storybook/dist/core-server/presets/common-preset.js")
  ) {
    body = `
      import { env as original } from ${original};
      import { replaceStorybookEnv } from ${adapters};
      export function env(...args) { return replaceStorybookEnv(() => original.apply(this, args)); }
    `;
  } else if (filename.endsWith("/vite-plugin-storybook-nextjs/dist/index.js")) {
    const fonts = JSON.stringify(
      new URL("./storybook-vite-next-fonts.js", import.meta.url).href,
    );
    const images = JSON.stringify(
      new URL("./storybook-vite-next-images.js", import.meta.url).href,
    );
    body = `
      import original from ${original};
      import { nextDirectory, refreshNextEnv } from ${adapters};
      import { withNextFonts } from ${fonts};
      import { withNextImages } from ${images};
      export default function nextPlugin(options) {
        const dir = nextDirectory(options?.dir);
        refreshNextEnv(${JSON.stringify(url)}, dir);
        return withNextImages(withNextFonts(original({ ...options, dir }), dir));
      }
    `;
  } else {
    return;
  }
  return `export * from ${original};\n${body}`;
}

function storybookCachePath(request: unknown): boolean {
  const file = filename(request);
  if (!file) return false;
  if (/[/\\]node_modules[/\\]\.cache[/\\]storybook(?:[/\\]|$)/.test(file))
    return true;
  const configured = process.env.CACHE_DIR;
  if (configured && !/^(?:1|0|true|false)$/.test(configured)) {
    const directory = path.resolve(configured, "storybook");
    if (inside(directory, file)) configuredCaches.add(directory);
  }
  return [...configuredCaches].some((directory) => inside(directory, file));
}
