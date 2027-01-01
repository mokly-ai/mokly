import { randomBytes } from "node:crypto";
import path from "node:path";

import type { ResolvedConfig } from "vite";

import type { ModulePaths } from "./module-paths.js";
import { viteFile, viteModuleSuffix } from "./vite-urls.js";

const stylesheet = /\.(?:css|scss|sass|less|styl|stylus|pcss|postcss|sss)$/;
const styleRequest =
  /\.(?:css|scss|sass|less|styl|stylus|pcss|postcss|sss)(?:$|\?)/;

export function viteStylesheet(file: string): boolean {
  return stylesheet.test(file);
}

/** Whether a module id names a stylesheet, as Vite reads it. A component can hold one in its query. */
export function viteStylesheetRequest(id: string): boolean {
  return styleRequest.test(id);
}

const valueQuery = /[?&](?:inline|raw|url|worker|sharedworker)\b/;

/**
 * A stylesheet import whose query gives a value, such as `?raw` or `?inline`.
 * Vite applies the CSS of every other stylesheet import to the page.
 */
export function viteStylesheetValue(id: string): boolean {
  const file = viteFile(id);
  return (
    file !== undefined &&
    viteStylesheet(file) &&
    valueQuery.test(viteModuleSuffix(id))
  );
}

export function viteCssModule(file: string): boolean {
  return viteStylesheet(file) && /\.module\.[^.]+$/.test(file);
}

export function viteCssEnabled(
  loaders: Record<string, string | undefined>,
  file: string,
): boolean {
  return (
    loaders[".css"] !== "empty" &&
    (!viteCssModule(file) || loaders[".module.css"] !== "empty")
  );
}

export function viteCssPath(file: string): string {
  return file.split(path.sep).join("/");
}

/** Rebase nested assets without handing them to Vite's asset loader. */
export class ViteCssUrls {
  private readonly prefix = `mokly-css-${randomBytes(12).toString("hex")}`;
  private readonly origin = `https://${this.prefix}.invalid`;
  private readonly replacements: string[] = [];

  constructor(
    private readonly config: ResolvedConfig,
    private readonly paths: ModulePaths,
    private readonly stylesheet: string,
  ) {}

  async preserve<T>(run: () => Promise<T>): Promise<T> {
    const origin = this.config.server.origin;
    this.config.server.origin = this.origin;
    try {
      return await run();
    } finally {
      if (origin === undefined) delete this.config.server.origin;
      else this.config.server.origin = origin;
    }
  }

  resolve(url: string, importer?: string): string | undefined {
    const file = importer && viteFile(importer);
    if (!file || /^(?:\/|[a-z][\w+.-]*:)/i.test(url)) return;
    const from = path.posix.dirname(this.paths.name(file));
    const to = path.posix.dirname(this.stylesheet);
    const prefix = path.posix.relative(to, from);
    if (!prefix) return;
    return this.mark(`${prefix}/${encodeURI(url)}`);
  }

  /** Mark a file that Vite resolved, for its URL from the folder of the stylesheet. */
  locate(file: string, suffix: string): string {
    const relative = path.posix.relative(
      path.posix.dirname(this.stylesheet),
      this.paths.name(file),
    );
    const url = relative.startsWith("../") ? relative : `./${relative}`;
    return this.mark(encodeURI(url) + suffix);
  }

  private mark(replacement: string): string {
    const index = this.replacements.push(replacement) - 1;
    return `${this.config.root}/${this.prefix}/${index}`;
  }

  owns(file: string): boolean {
    return viteCssPath(file).startsWith(`${this.config.root}/${this.prefix}/`);
  }

  restore(css: string): string {
    const browserBase = `${this.origin}${decodeURI(this.config.base)}`;
    return this.replace(css, browserBase).replaceAll(browserBase, "/");
  }

  /** Restore the marked URLs of a value, which keeps the other URLs of Vite. */
  restoreValue(css: string): string {
    const { base, server } = this.config;
    return this.replace(css, `${server.origin ?? ""}${decodeURI(base)}`);
  }

  private replace(css: string, base: string): string {
    return css.replaceAll(
      new RegExp(`${escapeRegExp(`${base}${this.prefix}/`)}(\\d+)`, "g"),
      (_, index: string) => this.replacements[Number(index)] ?? "",
    );
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
