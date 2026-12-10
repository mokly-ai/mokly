import {
  mimeEssence,
  readBoundedBody,
  readLiveResponse,
  sameResponseUrl,
  type LiveReadEnvironment,
} from "../catalogue/catalogue_response.js";

import { cssUrlAddresses } from "./presentation_css.js";
import { stylesheetImports } from "./presentation_css_imports.js";
import { isQuote, readString } from "./presentation_css_tokens.js";
import { activeStylesheets } from "./presentation_stylesheets.js";
import { resolvedAddress } from "./presentation_url.js";

const MAX_RESOURCE_BYTES = 64 * 1024 * 1024;

type FaceCondition = (view: NonNullable<Document["defaultView"]>) => boolean;

/** A binary font loaded for a snapshot and ready to register in its document. */
export interface SnapshotFont {
  face: FontFace;
  conditions: readonly FaceCondition[];
}

/** Find the snapshot's faces without rewriting or inlining its stylesheets. */
export async function loadSnapshotFonts(
  doc: Document,
  base: string,
  environment: LiveReadEnvironment,
  signal: AbortSignal,
): Promise<SnapshotFont[]> {
  const sheets = new Map<
    string,
    Promise<Uint8Array<ArrayBuffer> | undefined>
  >();
  const bytes = new Map<string, Promise<Uint8Array<ArrayBuffer> | undefined>>();
  const origin = new URL(environment.baseUrl).origin;

  function read(
    address: string,
    base: string,
    kind: "stylesheet" | "font",
  ): Promise<Uint8Array<ArrayBuffer> | undefined> | undefined {
    const resolved = resolvedAddress(address, base);
    if (!resolved) return;
    const url = new URL(resolved);
    if (url.origin !== origin || !["http:", "https:"].includes(url.protocol))
      return;
    // A URL fragment can select an SVG font but is never sent in an HTTP read.
    url.hash = "";
    const cache = kind === "stylesheet" ? sheets : bytes;
    const cached = cache.get(url.href);
    if (cached) return cached;
    const request = readLiveResponse(
      environment,
      kind,
      url,
      { signal },
      (response) => {
        const type = mimeEssence(response.headers.get("content-type"));
        if (
          !response.ok ||
          !sameResponseUrl(response.url, url) ||
          !(kind === "stylesheet" ? type === "text/css" : fontMime(type))
        )
          return undefined;
        return readBoundedBody(response, signal, MAX_RESOURCE_BYTES);
      },
    ).catch(() => {
      signal.throwIfAborted();
      return undefined;
    });
    cache.set(url.href, request);
    return request;
  }

  async function loadFace(
    rule: CSSFontFaceRule,
    base: string,
  ): Promise<FontFace | undefined> {
    const { style } = rule;
    const declaredFamily = style.getPropertyValue("font-family");
    const family = isQuote(declaredFamily.charAt(0))
      ? readString(declaredFamily, 0).value
      : declaredFamily;
    if (!family) return;
    for (const address of cssUrlAddresses(style.getPropertyValue("src"))) {
      const source = await read(address, base, "font");
      if (!source) continue;
      try {
        return await new FontFace(
          family,
          source,
          fontDescriptors(style),
        ).load();
      } catch {
        signal.throwIfAborted();
        // Try the next source when the browser cannot decode this one.
      }
    }
  }

  async function fromRules(
    rules: CSSRuleList,
    base: string,
    conditions: readonly FaceCondition[],
  ): Promise<SnapshotFont[]> {
    const faces = await Promise.all(
      Array.from(rules, async (rule) => {
        if (rule instanceof CSSFontFaceRule) {
          const face = await loadFace(rule, base);
          return face ? [{ face, conditions }] : [];
        }
        if (rule instanceof CSSGroupingRule) {
          const condition = ruleCondition(rule);
          return fromRules(
            rule.cssRules,
            base,
            condition ? [...conditions, condition] : conditions,
          );
        }
        return [];
      }),
    );
    return faces.flat();
  }

  async function fromSheet(
    href: string,
    base: string,
    parents: ReadonlySet<string>,
    conditions: readonly FaceCondition[],
  ): Promise<SnapshotFont[]> {
    const address = resolvedAddress(href, base);
    if (!address || parents.has(address)) return [];
    const body = await read(address, base, "stylesheet");
    return body
      ? fromCss(
          new TextDecoder().decode(body),
          address,
          new Set([...parents, address]),
          conditions,
        )
      : [];
  }

  async function fromCss(
    css: string,
    base: string,
    parents: ReadonlySet<string>,
    conditions: readonly FaceCondition[],
  ): Promise<SnapshotFont[]> {
    const sheet = new CSSStyleSheet();
    // A constructed stylesheet parses local rules but does not fetch imports.
    sheet.replaceSync(css);
    const faces = await Promise.all([
      ...stylesheetImports(css).map(({ href, media, supports }) =>
        fromSheet(href, base, parents, [
          ...conditions,
          ...(media ? [mediaCondition(media)] : []),
          ...(supports ? [supportsCondition(supports)] : []),
        ]),
      ),
      fromRules(sheet.cssRules, base, conditions),
    ]);
    return faces.flat();
  }

  if (
    typeof FontFace === "undefined" ||
    typeof CSSStyleSheet === "undefined" ||
    typeof CSSStyleSheet.prototype.replaceSync !== "function"
  )
    return [];
  const faces = await Promise.all(
    Array.from(activeStylesheets(doc), (element) => {
      const media = element.getAttribute("media");
      const conditions = media ? [mediaCondition(media)] : [];
      const href = element.getAttribute("href");
      return element.localName === "link" && href !== null
        ? fromSheet(href, base, new Set(), conditions)
        : fromCss(element.textContent ?? "", base, new Set(), conditions);
    }),
  );
  signal.throwIfAborted();
  return faces.flat();
}

function mediaCondition(query: string): FaceCondition {
  return (view) => view.matchMedia(query).matches;
}

function supportsCondition(query: string): FaceCondition {
  return (view) => view.CSS.supports(query);
}

function ruleCondition(rule: CSSGroupingRule): FaceCondition | undefined {
  if (rule instanceof CSSMediaRule) return mediaCondition(rule.conditionText);
  if (rule instanceof CSSSupportsRule)
    return supportsCondition(rule.conditionText);
}

function fontMime(value: string | undefined): boolean {
  return (
    value !== undefined &&
    (value.startsWith("font/") ||
      [
        "application/font-woff",
        "application/font-sfnt",
        "application/octet-stream",
        "application/vnd.ms-fontobject",
        "application/x-font-ttf",
      ].includes(value))
  );
}

const fontProperties = {
  ascentOverride: "ascent-override",
  descentOverride: "descent-override",
  featureSettings: "font-feature-settings",
  lineGapOverride: "line-gap-override",
  stretch: "font-stretch",
  style: "font-style",
  unicodeRange: "unicode-range",
  variationSettings: "font-variation-settings",
  weight: "font-weight",
} as const;

function fontDescriptors(style: CSSStyleDeclaration): FontFaceDescriptors {
  const descriptors: FontFaceDescriptors = {};
  for (const key of Object.keys(
    fontProperties,
  ) as (keyof typeof fontProperties)[]) {
    const value = style.getPropertyValue(fontProperties[key]);
    if (value) descriptors[key] = value;
  }
  return descriptors;
}
