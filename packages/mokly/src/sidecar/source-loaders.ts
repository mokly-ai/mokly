import type { Loader } from "esbuild";

/** The loader of each script extension that Mokly loads itself. */
export const sourceLoaders: Record<string, Loader> = {
  "": "js",
  ".js": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".jsx": "jsx",
  ".ts": "ts",
  ".mts": "ts",
  ".cts": "ts",
  ".tsx": "tsx",
  ".mtsx": "tsx",
  ".ctsx": "tsx",
  ".json": "json",
};

/** The loader of each `type` of an import attribute. */
export const attributeLoaders: Record<string, Loader> = {
  json: "json",
  text: "text",
  bytes: "binary",
};
