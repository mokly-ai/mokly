import type { Plugin, PluginOption } from "vite";

import type { loadVite } from "./vite-peers.js";

export const storybookBrowserPlugins = [
  "storybook:code-generator-plugin",
  "storybook:project-annotations-plugin",
  "storybook:inject-export-order-plugin",
  "storybook:strip-hmr-boundary-plugin",
  "storybook:react-docgen-plugin",
  "vite:react-docgen-typescript",
  "storybook:external-globals-plugin",
  "storybook:rollup-plugin-webpack-stats",
  "storybook:optimize-deps-plugin",
  "vite:storybook-inject-mocker-runtime",
];

/** Vite still provides the env object and its built-in values. */
export function storybookEnvPlugin(plugin: PluginOption): PluginOption {
  if (Array.isArray(plugin)) return plugin.map(storybookEnvPlugin);
  if (
    !plugin ||
    !("config" in plugin) ||
    plugin.name !== "storybook:env-plugin"
  )
    return plugin;
  const hook = plugin.config;
  if (typeof hook !== "function") return plugin;
  return {
    ...plugin,
    async config(config, env) {
      const result = await hook.call(this, config, env);
      if (!result?.define) return result;
      const define = Object.fromEntries(
        Object.entries(result.define).filter(([name]) =>
          name.startsWith("import.meta.env.STORYBOOK_"),
        ),
      );
      return { ...result, define };
    },
  };
}

export function storybookConditions(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
): Plugin {
  const conditions = ["storybook", "stories", "test"];
  return {
    name: "mokly-storybook-conditions",
    enforce: "post",
    configEnvironment(name, config) {
      const server = name === "ssr" || config.consumer === "server";
      if (!server && name !== "client") return;
      const resolve = config.resolve;
      return {
        resolve: {
          conditions: [
            ...new Set([
              ...conditions,
              ...(resolve?.conditions ??
                (server
                  ? vite.defaultServerConditions
                  : vite.defaultClientConditions)),
            ]),
          ],
          externalConditions: [
            ...new Set([
              ...conditions,
              ...(resolve?.externalConditions ??
                vite.defaultExternalConditions),
            ]),
          ],
        },
      };
    },
  };
}
