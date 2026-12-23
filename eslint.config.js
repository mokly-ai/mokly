import path from "node:path";

import eslint from "@eslint/js";
import { includeIgnoreFile } from "eslint/config";
import importPlugin, { createNodeResolver } from "eslint-plugin-import-x";
import globals from "globals";
import tseslint from "typescript-eslint";

import cloudRules from "./rules/eslint/cloud-rules.mjs";
import kebabCaseFileNames from "./scripts/eslint/kebab-case-file-names.mjs";
import noArtifactPathLiterals from "./scripts/eslint/no-artifact-path-literals.mjs";
import noDirectoryLiterals from "./scripts/eslint/no-directory-literals.mjs";
import noEagerFixtureSetup from "./scripts/eslint/no-eager-fixture-setup.mjs";
import noLateFixtureTeardown from "./scripts/eslint/no-late-fixture-teardown.mjs";
import noViewerIntrinsicElements, {
  viewerIntrinsicExemptions,
} from "./scripts/eslint/no-viewer-intrinsic-elements.mjs";
import { testTimingRestrictions } from "./scripts/eslint/test-timing-selectors.mjs";

const gitignorePath = path.join(import.meta.dirname, ".gitignore");
const uiPackage = path.join(import.meta.dirname, "packages/ui");

export default tseslint.config(
  includeIgnoreFile(gitignorePath, "Repository .gitignore patterns"),
  {
    ignores: [
      "**/.context/**",
      "**/.wrangler/**",
      "**/dist/**",
      "examples/basic/mokly-generated/**",
      "node_modules/**",
      // The API client that the OpenAPI generator writes, and the frozen
      // catalogues of the cloud contract fixtures, whose bytes the golden
      // files record.
      "packages/app/src/api/generated/**",
      "crates/mkc-mokly-contract/fixtures/**/src/**",
      "target/**",
    ],
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      import: importPlugin,
      mokly: {
        rules: {
          "kebab-case-file-names": kebabCaseFileNames,
          "no-artifact-path-literals": noArtifactPathLiterals,
          "no-directory-literals": noDirectoryLiterals,
          "no-eager-fixture-setup": noEagerFixtureSetup,
          "no-late-fixture-teardown": noLateFixtureTeardown,
          "no-viewer-intrinsic-elements": noViewerIntrinsicElements,
        },
      },
    },
    settings: {
      "import-x/internal-regex":
        "^@mokly/(?:mokly|model|frame|ui|viewer)(?:/|$)",
    },
    rules: {
      "import/first": "error",
      "import/no-duplicates": "error",
      "import/order": [
        "error",
        {
          groups: [
            "builtin",
            "external",
            "internal",
            "parent",
            ["sibling", "index"],
          ],
          alphabetize: { order: "asc", caseInsensitive: true },
          "newlines-between": "always",
        },
      ],
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // Tests must not assert elapsed time. The selectors and their forms are in
  // scripts/eslint/test-timing-selectors.mjs.
  {
    files: [
      "tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/viewer/tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/ui/tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/model/tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/frame/tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/app/scripts/**/*.test.{js,mjs,cjs,ts,tsx,mts,cts}",
    ],
    ignores: ["tests/helpers/durations.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...testTimingRestrictions],
    },
  },
  {
    files: ["tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      "mokly/no-eager-fixture-setup": "error",
      "mokly/no-late-fixture-teardown": "error",
    },
  },
  // The boundary between @mokly/ui and @mokly/viewer. The rules resolve
  // imports, and TypeScript sources import `.js` and `.mjs` specifiers that
  // name `.ts`, `.tsx`, and `.mts` files. Neither package reaches another
  // package by a relative path; the tests of both may import the shared test
  // helpers. tests/ui_boundary_lint.test.ts checks each rule.
  {
    files: [
      "packages/ui/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/viewer/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
    ],
    settings: {
      "import-x/resolver-next": [
        createNodeResolver({
          extensionAlias: {
            ".js": [".ts", ".tsx", ".js"],
            ".mjs": [".mts", ".mjs"],
          },
        }),
      ],
    },
    rules: {
      "import/no-relative-packages": [
        "error",
        { ignore: ["^(?:\\.\\./)+tests/helpers/"] },
      ],
    },
  },
  // A package component imports only what packages/ui/package.json declares
  // as a dependency or a peer, including types and other @mokly packages.
  {
    files: ["packages/ui/src/**/*.{js,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      "import/no-extraneous-dependencies": [
        "error",
        {
          packageDir: uiPackage,
          devDependencies: false,
          optionalDependencies: false,
          peerDependencies: true,
          includeInternal: true,
          includeTypes: true,
        },
      ],
    },
  },
  {
    files: ["packages/viewer/**/*.{js,mjs,cjs,ts,tsx,mts,cts}"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          basePath: import.meta.dirname,
          zones: [
            {
              target: "packages/viewer",
              from: "packages/ui/src",
              message: "Import @mokly/ui through its published subpaths.",
            },
          ],
        },
      ],
    },
  },
  // File names in @mokly/ui are kebab-case, so that a component file matches
  // its published subpath. tests/ui_file_names_lint.test.ts checks the rule.
  {
    files: [
      "packages/ui/src/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
      "packages/ui/tests/**/*.{js,mjs,cjs,ts,tsx,mts,cts}",
    ],
    rules: {
      "mokly/kebab-case-file-names": ["error", { root: uiPackage }],
    },
  },
  {
    files: ["packages/viewer/src/**/*.tsx"],
    ignores: viewerIntrinsicExemptions,
    rules: { "mokly/no-viewer-intrinsic-elements": "error" },
  },
  {
    files: [
      "packages/viewer/src/**/*.{ts,tsx}",
      "packages/model/src/**/*.{ts,tsx}",
      "packages/frame/src/**/*.{ts,tsx}",
    ],
    ignores: [
      "packages/model/src/catalogue/delivery_paths.ts",
      "packages/model/src/generated/catalogue/Namespace.ts",
    ],
    rules: {
      "mokly/no-directory-literals": "error",
    },
  },
  // Comparison artifact paths come only from the shared builders in
  // packages/viewer/src/navigation/routes.ts, which the Rust core mirrors in
  // crates/mokly-model/src/routes.rs. The rule covers the viewer source,
  // scripts and examples, and exempts the builders and test directories.
  {
    files: [
      "packages/viewer/src/**/*.{ts,tsx}",
      "scripts/**/*.{mjs,mts,ts}",
      "examples/**/*.{ts,tsx,mjs}",
      "docs/design/**/*.{ts,tsx,mjs}",
    ],
    ignores: ["packages/viewer/src/navigation/routes.ts", "**/tests/**"],
    rules: {
      "mokly/no-artifact-path-literals": "error",
    },
  },
  ...cloudRules,
);
