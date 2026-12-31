import { isWindowsDeviceName } from "@mokly/viewer/data";

const moduleUrl = import.meta.url;

export function urlPart(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function assetRoute(file: string): string | undefined {
  const parts = file
    .split("/")
    .map((part) =>
      part.startsWith(".") && part !== "." && part !== ".."
        ? `dot-${part.slice(1)}`
        : part,
    );
  for (const [index, part] of parts.entries()) {
    const scoped =
      parts[index - 1] === "node_modules" ||
      (/^[1-9]\d*$/u.test(parts[index - 1] ?? "") &&
        parts[index - 2] === "dot-mokly-roots" &&
        parts[index - 3] === "node_modules");
    const name = scoped ? part.replace(/^@/u, "") : part;
    if (
      !/^[a-z0-9][a-z0-9._~-]*$/iu.test(name) ||
      name.endsWith(".") ||
      isWindowsDeviceName(name.split(".")[0])
    )
      return;
  }
  return parts.map(urlPart).join("/");
}

/** The portable URL of an asset beside the live module directory. */
export function assetUrl(file: string): string {
  const route = assetRoute(file);
  if (route === undefined) throw new Error(`invalid asset path ${file}`);
  const target = new URL(`../assets/${route}`, moduleUrl).pathname.split("/");
  const source = location.pathname.split("/").slice(0, -1);
  const different = source.findIndex((part, index) => part !== target[index]);
  const common = different === -1 ? source.length : different;
  return "../".repeat(source.length - common) + target.slice(common).join("/");
}

export function replaceAssetTokens(text: string): string {
  return text.replace(
    /mokly-asset:\[([^\]]*)\]/gu,
    (token: string, file: string) =>
      assetRoute(file) === undefined ? token : assetUrl(file),
  );
}
