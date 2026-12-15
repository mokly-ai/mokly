/** A CSS rule in a stylesheet. */
export interface StyleRule {
  file: string;
  selector: string;
  body: string;
}

/**
 * The style rules of a stylesheet, including those inside `@layer`, `@media`
 * and other block at-rules, without comments. Statement at-rules such as
 * `@import` hold no rule.
 */
export function styleRules(file: string, source: string): StyleRule[] {
  const text = source.replace(/\/\*[^]*?\*\//gu, "");
  const rules: StyleRule[] = [];
  let start = 0;
  for (let at = 0; at < text.length; at++) {
    if (text[at] === ";" && text.slice(start, at).trim().startsWith("@")) {
      start = at + 1;
    } else if (text[at] === "{") {
      const prelude = text.slice(start, at).trim();
      if (prelude.startsWith("@")) {
        start = at + 1;
        continue;
      }
      const end = text.indexOf("}", at);
      const body = text.slice(at + 1, end === -1 ? text.length : end);
      rules.push({
        file,
        selector: prelude.replace(/\s+/gu, " "),
        body,
      });
      at = end === -1 ? text.length : end;
      start = at + 1;
    } else if (text[at] === "}") {
      start = at + 1;
    }
  }
  return rules.filter((rule) => rule.selector && rule.body.trim());
}

function channel(value: number): number {
  const ratio = value / 255;
  return ratio <= 0.04045 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of an opaque `#rgb` or `#rrggbb` color. */
function luminance(color: string): number {
  const hex = color.trim().replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((part) => part + part)
          .join("")
      : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(full))
    throw new Error(`not an opaque colour: ${color}`);
  return (
    0.2126 * channel(Number.parseInt(full.slice(0, 2), 16)) +
    0.7152 * channel(Number.parseInt(full.slice(2, 4), 16)) +
    0.0722 * channel(Number.parseInt(full.slice(4, 6), 16))
  );
}

/** WCAG contrast ratio, truncated to the two decimals the contract records. */
export function contrast(foreground: string, background: string): number {
  const first = luminance(foreground);
  const second = luminance(background);
  const ratio =
    (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  return Math.floor(ratio * 100) / 100;
}
