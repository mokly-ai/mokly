import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { APIRequestContext } from "@playwright/test";

import { ownExampleServerUrl } from "./example_servers.js";

/** Map a generated document route to the server or the file output. */
export function catalogueFileUrl(route: string): URL {
  const disk = process.env["MOKLY_PLAYWRIGHT_FILE_DIR"];
  if (disk)
    return pathToFileURL(
      path.join(path.resolve(disk), "static/mokly-generated", route),
    );
  const origin = ownExampleServerUrl();
  if (!origin) throw new Error("The browser example server is not ready");
  return new URL(`/static/mokly-generated/${route}`, origin);
}

/** Require a target to stay in the output directory or the served origin. */
export async function assertCatalogueResource(
  href: string,
  documentUrl: string,
): Promise<void> {
  const url = new URL(href);
  const disk = process.env["MOKLY_PLAYWRIGHT_FILE_DIR"];
  if (disk && new URL(documentUrl).protocol === "file:") {
    if (url.protocol !== "file:")
      throw new Error(`Catalogue resource leaves file output: ${href}`);
    const configured = path.resolve(disk);
    const root = await fs.realpath(configured);
    const target = fileURLToPath(url);
    const inside = (base: string, value: string) => {
      const relative = path.relative(base, value);
      return (
        relative !== ".." &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative)
      );
    };
    try {
      if (!inside(root, await fs.realpath(target)))
        throw new Error(`Catalogue resource leaves file output: ${href}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      if (!inside(configured, target) && !inside(root, target))
        throw new Error(`Catalogue resource leaves file output: ${href}`, {
          cause: error,
        });
    }
  } else if (url.origin !== new URL(documentUrl).origin) {
    throw new Error(`Catalogue resource leaves catalogue origin: ${href}`);
  }
}

/** The Static delivery job serves an already-built catalogue, not Serve. */
export function builtCatalogueDelivery(): boolean {
  return Boolean(
    process.env["MOKLY_PLAYWRIGHT_STATIC_DIR"] ||
    process.env["MOKLY_PLAYWRIGHT_FILE_DIR"],
  );
}

/** Static output publishes an inspector; Serve documents have no script. */
export function unexpectedDocumentScripts(): string {
  return builtCatalogueDelivery()
    ? 'script:not([src="/mokly-viewer/client/frame-probe.js"])'
    : "script";
}

/** Check portable resource targets through their actual delivery mode. */
export async function catalogueResourceExists(
  request: APIRequestContext,
  href: string,
): Promise<boolean> {
  const url = new URL(href);
  if (url.protocol === "file:") {
    url.hash = "";
    url.search = "";
    try {
      return (await fs.stat(fileURLToPath(url))).isFile();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
  }
  return (await request.get(href)).ok();
}
