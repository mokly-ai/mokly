import type { Plugin, PluginOption } from "vite";

export const nextImageAssetQuery = "?mokly-next-image";

export function withNextImages(plugins: PluginOption[]): PluginOption[] {
  return plugins.map((plugin) => {
    if (
      !plugin ||
      !("name" in plugin) ||
      plugin.name !== "vite-plugin-storybook-nextjs-image"
    )
      return plugin;
    const image: Plugin = plugin;
    const { load, resolveId } = image;
    if (typeof load !== "function" || typeof resolveId !== "function")
      return image;
    return {
      ...image,
      resolveId(source, importer, options) {
        if (source.endsWith(nextImageAssetQuery)) return null;
        return resolveId.call(this, source, importer, options);
      },
      async load(id, options) {
        const result = await load.call(this, id, options);
        if (
          typeof result !== "string" ||
          !id.startsWith("\0virtual:next-image:")
        )
          return result;
        return result.replace(
          /(^\s*import (?:image|src) from "[^"\r\n]*)\?ignore";/mu,
          `$1${nextImageAssetQuery}";`,
        );
      },
    };
  });
}
