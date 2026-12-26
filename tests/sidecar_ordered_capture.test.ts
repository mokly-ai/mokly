import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";

import { manifest, testReuse, testWindow } from "./helpers/ordered_capture.js";
import type { Lookup } from "./helpers/ordered_capture.js";

const style = "a { color: red }";
const styles = {
  loaders: { ".style": "css" },
  resolveExtensions: [".style", ".js"],
} satisfies Partial<BundleParams["moduleResolution"]>;

/** A package style, and a stylesheet that imports it by a bare name. */
const packageStyle = {
  "entry.mjs": 'import "./styles/main.style";',
  "styles/main.style": '@import "theme/variant";',
  "node_modules/theme/package.json": manifest({ name: "theme" }),
  "node_modules/theme/variant.style": style,
};

const lookups: Lookup[] = [
  {
    name: "a file beside a stylesheet",
    files: { ...packageStyle, "styles/theme/other.style": style },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/new.style"],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
  {
    name: "a stylesheet folder that is not there",
    files: packageStyle,
    selected: "node_modules/theme/variant.style",
    unrelated: [],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
  {
    name: "the index of a folder beside a stylesheet",
    files: { ...packageStyle, "styles/theme/variant/other.style": style },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/new.style", "styles/theme/new.style"],
    earlier: "styles/theme/variant/index.style",
    resolution: styles,
  },
  {
    name: "the main file of a folder beside a stylesheet",
    files: {
      ...packageStyle,
      "styles/theme/variant/package.json": manifest({ main: "./lib/main" }),
      "styles/theme/variant/lib/other.style": style,
    },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/lib/new.style"],
    earlier: "styles/theme/variant/lib/main.style",
    resolution: styles,
  },
  {
    name: "a file beside the stylesheet of an earlier JavaScript import",
    files: {
      ...packageStyle,
      "entry.mjs": 'import "./styles/main.js";',
      "styles/main.js": 'import "theme/variant"; import "./main.style";',
      "styles/theme/other.style": style,
    },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/new.style"],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
  {
    name: "an asset beside a stylesheet",
    files: {
      "entry.mjs": 'import "./styles/main.style";',
      "styles/main.style": 'a { background: url("theme/variant") }',
      "styles/theme/other.data": "",
      "node_modules/theme/variant.data": "",
    },
    selected: "node_modules/theme/variant.data",
    unrelated: ["styles/theme/new.data"],
    earlier: "styles/theme/variant.data",
    resolution: {
      loaders: { ".style": "css", ".data": "dataurl" },
      resolveExtensions: [".js", ".data"],
    },
  },
  {
    name: "style imports of a folder and of the file beside it",
    files: {
      "entry.mjs": 'import "./styles/main.style";',
      "styles/main.style": '@import "theme/variant/"; @import "theme/variant";',
      "styles/theme/variant.style": style,
      "styles/theme/variant/index.style": style,
    },
    selected: "styles/theme/variant/index.style",
    unrelated: [],
    earlier: "styles/theme/variant/index.sheet",
    resolution: {
      loaders: { ".style": "css", ".sheet": "css" },
      resolveExtensions: [".sheet", ".style"],
    },
  },
  {
    name: "a link that reaches nothing beside a stylesheet",
    files: packageStyle,
    links: { "styles/theme/variant.style": "away/variant.style" },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/new.style"],
    earlier: "away/variant.style",
    resolution: styles,
  },
  {
    name: "a folder with the name of a manifest",
    files: {
      ...packageStyle,
      "styles/theme/variant/package.json/other.txt": "",
    },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/new.style"],
    earlier: "styles/theme/variant/index.style",
    resolution: styles,
  },
];

for (const lookup of lookups) testReuse(lookup);
testWindow(lookups[0]!, "theme/variant");
