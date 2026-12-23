/**
 * Capture the gallery pictures again: one desktop screen of each listed
 * project, light and dark, from the ready publication of its `main` branch.
 * The script reads the public project and branch routes of the API with no
 * credential, opens the published static views at 1280 × 800 and writes one
 * WebP for each scheme under `gallery/`, sized for a card about 600 CSS
 * pixels wide at 2x. The list of projects and the screen of each come from
 * `gallery/projects.json`, through `src/gallery.ts`. The site page and the
 * site mockups show the same files.
 *
 * Usage: node scripts/gallery-pictures.mjs
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import sharp from "sharp";

import {
  GALLERY_PROJECTS,
  GALLERY_SCHEMES,
  PICTURE_SIZE,
  pictureName,
} from "../src/gallery.ts";

/** The public API, and the origin that its public reads accept. */
const API = "https://api.mokly.ai/v1";
const SITE_ORIGIN = "https://mokly.ai";

/** The branch whose ready publication the pictures show. */
const BRANCH = "main";

/** The size of the window that the screen draws in. */
export const CAPTURE = { height: 800, width: 1280 };

/** The WebP quality, which keeps a picture below about 120 KB. */
const QUALITY = 88;

/** The folder that holds the pictures. */
export const PICTURE_DIRECTORY = fileURLToPath(
  new URL("../gallery/", import.meta.url),
);

/**
 * The publication that the pictures show: the ready target of `main`, which
 * the branch list names `latestPublicationId`.
 * @param {{ items: readonly { latestPublicationId: string | null; name: string }[] }} branches
 */
export function mainPublication(branches) {
  const main = branches.items.find((branch) => branch.name === BRANCH);
  if (!main?.latestPublicationId)
    throw new Error(`${BRANCH} has no ready publication`);
  return main.latestPublicationId;
}

/**
 * The published static view of one screen on the desktop, in one scheme.
 * @param {string} publication
 * @param {string} screen
 * @param {import("../src/gallery.ts").GalleryScheme} scheme
 */
export function screenAddress(publication, screen, scheme) {
  const file =
    scheme === "dark" ? "index.desktop.dark.html" : "index.desktop.html";
  return `https://p-${publication}.moklyusercontent.com/static/mokly-generated/${screen}/${file}`;
}

/**
 * One public read of the API.
 * @param {string} route
 */
async function read(route) {
  const response = await fetch(`${API}${route}`, {
    headers: { Origin: SITE_ORIGIN },
  });
  if (!response.ok) throw new Error(`${route}: HTTP ${response.status}`);
  return response.json();
}

/**
 * The ready publication of a listed project's `main` branch.
 * @param {{ project: string; workspace: string }} source
 */
async function publicationOf(source) {
  const project = await read(
    `/workspaces/by-slug/${source.workspace}/projects/${source.project}`,
  );
  return mainPublication(await read(`/projects/${project.id}/branches`));
}

async function main() {
  await mkdir(PICTURE_DIRECTORY, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const source of GALLERY_PROJECTS) {
      const publication = await publicationOf(source);
      for (const scheme of GALLERY_SCHEMES) {
        const page = await browser.newPage({
          colorScheme: scheme,
          reducedMotion: "reduce",
          viewport: CAPTURE,
        });
        const address = screenAddress(publication, source.screen, scheme);
        const response = await page.goto(address, { waitUntil: "load" });
        if (!response?.ok())
          throw new Error(`${address}: HTTP ${response?.status()}`);
        await page.evaluate(() => globalThis.document.fonts.ready);
        const picture = await sharp(await page.screenshot())
          .resize(PICTURE_SIZE.width, PICTURE_SIZE.height)
          .webp({ effort: 6, quality: QUALITY })
          .toBuffer();
        const file = path.join(PICTURE_DIRECTORY, pictureName(source, scheme));
        await writeFile(file, picture);
        process.stdout.write(
          `${path.basename(file)}: ${Math.round(picture.length / 1024)} KB from ${publication}\n`,
        );
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
