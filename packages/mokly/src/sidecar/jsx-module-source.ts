import path from "node:path";

import { spreadKeyMark } from "./story-spread-keys.js";

type JsxMode = "development" | "production";

/** Whose JSX a shim takes: a repository module's, with or without story uses, or a package's. */
export type JsxCaller = "stories" | "repository" | "package";

export function jsxRuntimeMode(specifier: string): JsxMode | undefined {
  if (specifier.endsWith("/jsx-dev-runtime")) return "development";
  if (specifier.endsWith("/jsx-runtime")) return "production";
}

/**
 * The entry points that wrap an installed runtime without story uses. Only a
 * wrapper changes: each other call reaches the runtime with its own arguments.
 */
function installedEntryPoints(mode: JsxMode): string {
  const site =
    mode === "development"
      ? "moklyStory.jsxSites.source(located(rest[1]))"
      : "undefined";
  return (mode === "development" ? ["jsxDEV"] : ["jsx", "jsxs"])
    .map(
      (name) => `export function ${name}(...call) {
          const [type, props, key, ...rest] = call;
          if (!wrapper(type)) return factory.${name}(...call);
          const create = (type, props, key) => factory.${name}(type, props, key, ...rest);
          return record(create, type, props, key, ${site});
        }`,
    )
    .join("\n");
}

export function jsxModuleSource(
  root: string,
  configurationDirectory: string,
  caller: JsxCaller,
  mode: JsxMode,
  original?: string,
): string {
  const runtime = JSON.stringify(original ?? "react/jsx-runtime");
  const recordStoryUses = caller === "stories";
  // Repository modules can hold edits, which move the compiled columns.
  const edited = caller !== "package";
  const authored = edited
    ? "moklyStory.jsxSites.source(located(site))"
    : "located(site)";
  const callSiteFile = edited
    ? "runtime.callSiteFile(source.fileName)"
    : "source.fileName";
  // Without story uses and a wrapped jsxDEV, only Mokly components read the call site.
  const componentSitesOnly =
    mode === "development" && !recordStoryUses && !original;
  const entryPoints =
    original && !recordStoryUses
      ? installedEntryPoints(mode)
      : mode === "production"
        ? `export function jsx(type, props, key) {
          return record(factory.jsx, type, props, key);
        }
        export function jsxs(type, props, key) {
          return record(factory.jsxs, type, props, key);
        }`
        : componentSitesOnly
          ? `export function jsxDEV(type, props, key, staticChildren, source) {
          return record(staticChildren ? factory.jsxs : factory.jsx, type, props, key, source);
        }`
          : `export function jsxDEV(type, props, key, staticChildren, site, self) {
          site = ${authored};
          const create = ${
            original
              ? "(type, props, key) => factory.jsxDEV(type, props, key, staticChildren, site, self)"
              : "staticChildren ? factory.jsxs : factory.jsx"
          };
          return record(create, type, props, key, site);
        }`;
  return `import * as factory from ${runtime};
        import { resolve } from "node:path";
        ${edited ? 'import runtime from "mokly:runtime";\n        export const moklyStory = runtime.storyUses;' : ""}
        ${original || mode === "production" ? `export * from ${runtime}; export default factory.default;` : ""}
        ${original && !recordStoryUses ? "" : "export const Fragment = factory.Fragment;"}
        function wrapper(type) { return type && type[Symbol.for("mokly.component")]; }
        const locate = source => ({...source, fileName: resolve(${JSON.stringify(path.resolve(root, configurationDirectory))}, ${callSiteFile})});
        const located = source => source && typeof source.fileName === "string" ? locate(source) : undefined;
        ${
          recordStoryUses
            ? `// React's createElement fills these defaults, and its JSX factories do not.
        function createdProps(type, props) {
          delete props[${spreadKeyMark}];
          const defaults = type && type.defaultProps;
          for (const name in defaults) if (props[name] === undefined) props[name] = defaults[name];
        }`
            : ""
        }
        function record(create, type, props, key, site) {
          if (props && Object.hasOwn(props, "key")) {
            const { key: spread, ...supplied } = props;
            props = supplied;
            if (spread !== undefined) key = spread;
            ${
              recordStoryUses
                ? `if (Object.hasOwn(props, ${spreadKeyMark})) createdProps(type, props);`
                : ""
            }
          }
          if (wrapper(type)) {
            ${componentSitesOnly ? `site = ${authored};` : ""}
            return create(type, {...props, __moklyKey: key,
              ...(site ? {__moklySource: site} : {})}, key);
          }
          ${
            recordStoryUses
              ? "return moklyStory.element(create, type, props, key, site);"
              : "return create(type, props, key);"
          }
        }
        ${entryPoints}`;
}
