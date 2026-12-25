import { parse, type ParseResult } from "@babel/parser";
import type { Program } from "@babel/types";

import type { EditedModule, StoryBodyEdits } from "./story-body-edits.js";

/** A module that a source transform edits, and how its compiler reads it. */
export interface ModuleForm {
  file: string;
  /** The file name in the call sites of the compiled JSX. */
  siteName: string;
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
  form: ModuleForm,
  {
    helper,
    before = "",
    after = "",
    tail = "",
  }: { helper: string; before?: string; after?: string; tail?: string },
): EditedModule {
  const locations = uniqueName(source, "__moklySites");
  const commonjs = form.kind === "source" && program.sourceType === "script";
  const runtime = "react/jsx-dev-runtime";
  const requireHelper = commonjs
    ? `const ${helper}=require("${runtime}").moklyStory;`
    : "";
  edits.insert(
    program.body[0]!.start!,
    `;${requireHelper}${before}${helper}.sites(${JSON.stringify(form.siteName)},${locations}());${after}`,
  );
  const { code, edits: applied, sites } = edits.finish();
  const importHelper = commonjs
    ? ""
    : `import {moklyStory as ${helper}} from "${runtime}";\n`;
  return {
    code: `${code}\n${importHelper}function ${locations}(){return ${JSON.stringify(sites)};}\n${tail}`,
    edits: applied,
  };
}
