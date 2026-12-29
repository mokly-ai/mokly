import fs from "node:fs";
import path from "node:path";

import type { CompiledGeneration } from "../generated/sidecar/CompiledGeneration.js";
import type { TemplateImport } from "../generated/sidecar/TemplateImport.js";

import { everyInput, missingFile } from "./file-digests.js";
import { OutsideRootsError } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { matchedEntries } from "./template-imports.js";
import type { TemplateLookup } from "./template-imports.js";

/** `skipped` in `crates/mokly-catalogue/src/template_imports.rs` holds the same names. */
const skipped = (folder: string) =>
  folder === "node_modules" || folder === ".git";

/** The lookups that a reuse check repeats. No name exists for a folder outside the roots. */
export function templateEvidence(
  lookups: readonly TemplateLookup[],
  paths: Pick<ModulePaths, "metadataName">,
): Pick<CompiledGeneration, "templateImports"> {
  const imports = new Map<string, TemplateImport>();
  for (const { directory, expression, nested, files } of lookups) {
    const key = JSON.stringify([directory, expression]);
    if (imports.has(key)) continue;
    try {
      const name = paths.metadataName(directory);
      const recorded = files.filter(
        (file) => !file.split("/").slice(0, -1).some(skipped),
      );
      const value = { directory, name, expression, nested };
      imports.set(key, { ...value, files: recorded.sort() });
    } catch (error) {
      if (!(error instanceof OutsideRootsError)) throw error;
    }
  }
  return imports.size ? { templateImports: [...imports.values()] } : {};
}

/** Whether each lookup of a compile still matches the recorded files. */
export function currentTemplates({
  templateImports,
}: Pick<CompiledGeneration, "templateImports">): Promise<boolean> {
  return everyInput(templateImports ?? [], currentTemplate);
}

/** A file that appeared during the compile is not among the recorded files. */
async function currentTemplate({
  directory,
  files,
  ...pattern
}: TemplateImport): Promise<boolean> {
  const names: string[] = [];
  for (const [name, entry] of await matchedEntries(
    directory,
    pattern,
    undefined,
    skipped,
  ))
    if (!entry.isSymbolicLink() || reachesFile(path.join(directory, name)))
      names.push(name);
  return JSON.stringify(names.sort()) === JSON.stringify(files);
}

function reachesFile(link: string): boolean {
  try {
    return !fs.statSync(link).isDirectory();
  } catch (error) {
    if (missingFile(error)) return false;
    throw error;
  }
}
