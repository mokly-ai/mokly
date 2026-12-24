/**
 * Capture the gallery pictures again: one desktop screen of each named
 * project, light and dark, from the ready publication of its default branch.
 * The script reads the public project and branch routes of the API with no
 * credential, opens the published static views at 1280 × 800 and writes one
 * WebP for each scheme under `gallery/`, sized for a card about 600 CSS
 * pixels wide at 2x. The list of projects and the screen of each come from
 * `gallery/projects.json`, through `src/gallery.ts`. The site page and the
 * site mockups show the same files.
 *
 * The branch list marks no default branch, so the person who runs the script
 * confirms its name for each project. The other listed projects keep their
 * pictures.
 *
 * Usage: node scripts/gallery-pictures.mjs {workspace}/{project}={default branch}...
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

/** The size of the window that the screen draws in. */
export const CAPTURE = { height: 800, width: 1280 };

/** The WebP quality, which keeps a picture below about 120 KB. */
const QUALITY = 88;

/** The folder that holds the pictures. */
export const PICTURE_DIRECTORY = fileURLToPath(
  new URL("../gallery/", import.meta.url),
);

/**
 * The publication that the pictures show: the ready target of the first
 * branch of the list, which a card also opens. The list puts the default
 * branch first only when it holds that branch, so the first name must be the
 * default branch that a person confirmed.
 * @param {{ items: readonly { latestPublicationId: string | null; name: string }[] }} branches
 * @param {string} defaultBranch
 */
export function defaultPublication(branches, defaultBranch) {
  const [branch] = branches.items;
  if (branch?.name !== defaultBranch)
    throw new Error(
      `the first branch is ${branch?.name ?? "missing"}, not ${defaultBranch}`,
    );
  if (!branch.latestPublicationId)
    throw new Error(`${branch.name} has no ready publication`);
  return branch.latestPublicationId;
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
 * The ready publication of a listed project's default branch.
 * @param {{ project: string; workspace: string }} source
 * @param {string} defaultBranch
 */
async function publicationOf(source, defaultBranch) {
  const project = await read(
    `/workspaces/by-slug/${source.workspace}/projects/${source.project}`,
  );
  return defaultPublication(
    await read(`/projects/${project.id}/branches`),
    defaultBranch,
  );
}

/**
 * The projects to capture, from arguments such as `firna/mokly=main`, each
 * with its confirmed default branch.
 * @param {readonly string[]} args
 */
export function captureTargets(args) {
  if (args.length === 0)
    throw new Error("name each project as {workspace}/{project}={branch}");
  return args.map((arg) => {
    const split = arg.indexOf("=");
    const address = arg.slice(0, split);
    const defaultBranch = arg.slice(split + 1);
    const source = GALLERY_PROJECTS.find(
      (project) => `${project.workspace}/${project.project}` === address,
    );
    if (split === -1 || !source || defaultBranch === "")
      throw new Error(`${arg} names no listed project and branch`);
    return { defaultBranch, source };
  });
}

async function main() {
  const targets = captureTargets(process.argv.slice(2));
  await mkdir(PICTURE_DIRECTORY, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const { defaultBranch, source } of targets) {
      const publication = await publicationOf(source, defaultBranch);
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
