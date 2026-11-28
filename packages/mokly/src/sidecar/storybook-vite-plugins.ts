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
  "storybook:mock-loader",
  "storybook:mock-loader-preview",
];

/** Vite still provides the server env object and its built-in values. */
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
      return {
        ...result,
        define: Object.fromEntries(
          Object.entries(result.define).filter(([name]) =>
            name.startsWith("import.meta.env.STORYBOOK_"),
          ),
        ),
        environments: {
          ...result.environments,
          client: {
            ...result.environments?.client,
            define: {
              ...result.environments?.client?.define,
              ...result.define,
            },
          },
        },
      };
    },
  };
}

export function storybookServerConditions(
  vite: Awaited<ReturnType<typeof loadVite>>["api"],
): Plugin {
  const conditions = ["storybook", "stories", "test"];
  return {
    name: "mokly-storybook-server-conditions",
    enforce: "post",
    configEnvironment(name, config) {
      if (name !== "ssr" && config.consumer !== "server") return;
      const resolve = config.resolve;
      return {
        resolve: {
          conditions: [
            ...new Set([
              ...conditions,
              ...(resolve?.conditions ?? vite.defaultServerConditions),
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
