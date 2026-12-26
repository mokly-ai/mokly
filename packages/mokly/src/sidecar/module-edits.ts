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

interface RegistrationText {
  helper: string;
  before?: string;
  after?: string;
  tail?: string;
  /** Load the helper before the imports of the module, so that a circular import can use it. */
  importFirst?: boolean;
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
    importFirst = false,
  }: RegistrationText,
): EditedModule {
  const locations = uniqueName(source, "__moklySites");
  const commonjs = form.kind === "source" && program.sourceType === "script";
  const runtime = "react/jsx-dev-runtime";
  const loadHelper = commonjs
    ? `const ${helper}=require("${runtime}").moklyStory;`
    : `import {moklyStory as ${helper}} from "${runtime}";`;
  const early = commonjs || importFirst;
  const { file, siteName } = form;
  const authoredFile = siteName === file ? "" : `,${JSON.stringify(file)}`;
  edits.insert(
    program.body[0]!.start!,
    `;${early ? loadHelper : ""}${before}${helper}.jsxSites.add(${JSON.stringify(siteName)},${locations}()${authoredFile});${after}`,
  );
  const { code, edits: applied, sites } = edits.finish();
  const importHelper = early ? "" : `${loadHelper}\n`;
  return {
    sites,
    code: `${code}\n${importHelper}function ${locations}(){return ${JSON.stringify(sites)};}\n${tail}`,
    edits: applied,
  };
}
