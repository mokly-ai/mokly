import path from "node:path";

import { spreadKeyMark } from "./story-spread-keys.js";

type JsxMode = "development" | "production";

export function jsxRuntimeMode(specifier: string): JsxMode | undefined {
  if (specifier.endsWith("/jsx-dev-runtime")) return "development";
  if (specifier.endsWith("/jsx-runtime")) return "production";
}

export function jsxModuleSource(
  root: string,
  configurationDirectory: string,
  recordStoryUses: boolean,
  mode: JsxMode,
  original?: string,
): string {
  const runtime = JSON.stringify(original ?? "react/jsx-runtime");
  // Without story uses and a wrapped jsxDEV, only Mokly components read the call site.
  const componentSitesOnly =
    mode === "development" && !recordStoryUses && !original;
  const entryPoints =
    mode === "production"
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
        : `export function jsxDEV(type, props, key, staticChildren, source, self) {
          let site = located(source);
          ${recordStoryUses ? "site = moklyStory.source(site);" : ""}
          const create = ${
            original
              ? "(type, props, key) => factory.jsxDEV(type, props, key, staticChildren, site, self)"
              : "staticChildren ? factory.jsxs : factory.jsx"
          };
          return record(create, type, props, key, site);
        }`;
  return `import * as factory from ${runtime};
        import { resolve } from "node:path";
        ${recordStoryUses ? 'import runtime from "mokly:runtime";\n        export const moklyStory = runtime.storyUses;' : ""}
        ${original || mode === "production" ? `export * from ${runtime}; export default factory.default;` : ""}
        export const Fragment = factory.Fragment;
        const locate = source => ({...source, fileName: resolve(${JSON.stringify(path.resolve(root, configurationDirectory))}, source.fileName)});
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
          ${recordStoryUses ? "let created = false;" : ""}
          if (props && Object.hasOwn(props, "key")) {
            const { key: spread, ...supplied } = props;
            props = supplied;
            if (spread !== undefined) key = spread;
            ${
              recordStoryUses
                ? `created = Object.hasOwn(props, ${spreadKeyMark});
            if (created) createdProps(type, props);`
                : ""
            }
          }
          if (type && type[Symbol.for("mokly.component")]${recordStoryUses ? " && !created" : ""}) {
            ${componentSitesOnly ? "site = located(site);" : ""}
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
