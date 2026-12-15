import type { ResolveHookSync } from "node:module";
import { fileURLToPath } from "node:url";

const bindingRequest = "next/dist/build/swc/index.js";
const pluginDirectory = "/node_modules/vite-plugin-storybook-nextjs/";

const adapters = new Map<string, string>();
const swcBindings = new Set<string>();
const installationEffects = new Set([
  "../../lib/download-swc",
  "../../lib/patch-incorrect-lockfile",
  "../../telemetry/events/swc-load-failure",
]);

/** Keep Next's Storybook plugins on the files in the selected installation. */
export const resolveStorybookNextIo: ResolveHookSync = (
  specifier,
  context,
  nextResolve,
) => {
  const parent = context.parentURL ?? "";
  if (
    swcBindings.has(parent) &&
    installationEffects.has(specifier.replace(/\.js$/, ""))
  )
    return { url: import.meta.url, format: "module", shortCircuit: true };

  const resolved = nextResolve(specifier, context);
  if (
    specifier !== bindingRequest ||
    !parent.includes(pluginDirectory) ||
    !resolved.url.startsWith("file:")
  )
    return resolved;

  const module = resolved.url;
  let url = adapters.get(module);
  if (!url) {
    swcBindings.add(module);
    url = `data:text/javascript;base64,${Buffer.from(swcAdapter(module)).toString("base64")}`;
    adapters.set(module, url);
  }
  return { url, format: "module", shortCircuit: true };
};

const skip = () => Promise.resolve();
export {
  skip as downloadNativeNextSwc,
  skip as downloadWasmSwc,
  skip as eventSwcLoadFailure,
  skip as patchIncorrectLockfile,
};

function swcAdapter(bindings: string): string {
  const original = JSON.stringify(bindings);
  // SWC falls back to memory if its cache root cannot be a directory.
  const cacheRoot = JSON.stringify(fileURLToPath(bindings));
  return `
    export * from ${original};
    import { transform as compile } from ${original};
    export function transform(code, options) {
      const settings = options.jsc?.experimental;
      if (!Array.isArray(settings?.plugins)) return compile(code, options);
      const { plugins, cacheRoot, ...experimental } = settings;
      if (plugins.length) {
        experimental.plugins = plugins;
        experimental.cacheRoot = ${cacheRoot};
      }
      return compile(code, { ...options, jsc: { ...options.jsc, experimental } });
    }
  `;
}
