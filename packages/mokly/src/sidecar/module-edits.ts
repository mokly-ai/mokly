import { parse, type ParseResult } from "@babel/parser";
import type { Program } from "@babel/types";

import type { EditedModule, StoryBodyEdits } from "./story-body-edits.js";

/** How the compiler reads a module that a source transform edits. */
export interface ModuleForm {
  kind: "esm" | "source";
  typescript: boolean;
  jsx: boolean;
}

export function parseModule(
  source: string,
  { typescript, jsx }: ModuleForm,
): ParseResult | undefined {
  try {
    return parse(source, {
      sourceType: "unambiguous",
      tokens: true,
      plugins: [
        "decorators-legacy",
        "deprecatedImportAssert",
        ...(typescript ? (["typescript"] as const) : []),
        ...(jsx ? (["jsx"] as const) : []),
      ],
    });
  } catch {
    // The selected compiler remains responsible for the module's syntax.
    return;
  }
}

export function uniqueName(source: string, base: string): string {
  let name = base;
  while (source.includes(name)) name += "_";
  return name;
}

/** Finish the edits of a module, which first gives the runtime its authored JSX columns. */
export function registeredEdits(
  source: string,
  edits: StoryBodyEdits,
  program: Program,
  file: string,
  form: ModuleForm,
  {
    helper,
    before = "",
    after = "",
  }: { helper: string; before?: string; after?: string },
): EditedModule {
  const locations = uniqueName(source, "__moklySites");
  const commonjs = form.kind === "source" && program.sourceType === "script";
  const runtime = "react/jsx-dev-runtime";
  const requireHelper = commonjs
    ? `const ${helper}=require("${runtime}").moklyStory;`
    : "";
  edits.insert(
    program.body[0]!.start!,
    `;${requireHelper}${before}${helper}.sites(${JSON.stringify(file)},${locations}());${after}`,
  );
  const { code, edits: applied, sites } = edits.finish();
  const importHelper = commonjs
    ? ""
    : `import {moklyStory as ${helper}} from "${runtime}";\n`;
  return {
    code: `${code}\n${importHelper}function ${locations}(){return ${JSON.stringify(sites)};}\n`,
    edits: applied,
  };
}
