import { PackageJson, parsePackageJson } from "./package-json.js";

export function jsonObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Parse the JSON comments and trailing commas accepted in TypeScript configurations. */
export function parseJson(text: string): unknown {
  return JSON.parse(plainJson(text));
}

/**
 * Read a TypeScript configuration as esbuild does. It uses the first value of a
 * repeated key, and it joins the targets of a repeated `paths` pattern.
 */
export function parseEsbuildConfig(text: string): Record<string, unknown> {
  return esbuildValues(
    parsePackageJson(plainJson(text), ["compilerOptions", "extends"]),
  );
}

function esbuildValues(
  json: PackageJson,
  patterns = false,
): Record<string, unknown> {
  const values = new Map<string, unknown>();
  for (const [key, value] of json.entries) {
    const first = values.get(key);
    if (!values.has(key))
      values.set(
        key,
        value instanceof PackageJson
          ? esbuildValues(value, key === "paths")
          : value,
      );
    else if (patterns && Array.isArray(value))
      values.set(key, Array.isArray(first) ? [...first, ...value] : value);
  }
  return Object.fromEntries(values);
}

/** The characters that end a line comment for esbuild. */
const lineEnds = ["\n", "\r", "\u2028", "\u2029"];

function plainJson(text: string): string {
  let cleaned = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index]!;
    if (quoted) {
      cleaned += character;
      if (character === "\\") cleaned += text[++index] ?? "";
      else if (character === '"') quoted = false;
    } else if (character === '"') {
      quoted = true;
      cleaned += character;
    } else if (character === "/" && text[index + 1] === "/") {
      while (index < text.length && !lineEnds.includes(text[index]!)) index++;
      cleaned += "\n";
    } else if (character === "/" && text[index + 1] === "*") {
      index += 2;
      while (
        index < text.length &&
        !(text[index] === "*" && text[index + 1] === "/")
      )
        index++;
      if (index >= text.length)
        throw new Error("unterminated configuration comment");
      index++;
      cleaned += " ";
    } else cleaned += character;
  }
  quoted = false;
  let result = "";
  for (let index = 0; index < cleaned.length; index++) {
    const character = cleaned[index]!;
    if (quoted) {
      result += character;
      if (character === "\\") result += cleaned[++index] ?? "";
      else if (character === '"') quoted = false;
    } else if (character === '"') {
      quoted = true;
      result += character;
    } else {
      let next = index + 1;
      if (character === ",")
        while (next < cleaned.length && /\s/.test(cleaned[next]!)) next++;
      if (character !== "," || !["}", "]"].includes(cleaned[next] ?? ""))
        result += character;
    }
  }
  return result.replace(/^\uFEFF/, "");
}
