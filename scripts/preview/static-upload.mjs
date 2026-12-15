import fs from "node:fs/promises";
import path from "node:path";

/**
 * The entries of a Pages upload that Cloudflare runs as server code: a Pages
 * Function in advanced mode, as a file or as a folder, and the routes of a
 * Function. `_headers` and `_redirects` stay, because Pages applies them to
 * the static files.
 */
const SERVER_ENTRIES = ["_worker.js", "_routes.json"];

/**
 * Remove each server entry from the top of a Pages upload, so that the
 * deploy publishes static files only. Resolve to the paths that it removed.
 */
async function keepStaticFiles(directory) {
  if (!(await fs.lstat(directory)).isDirectory())
    throw new Error(`${directory} is not a folder.`);
  const removed = [];
  for (const name of SERVER_ENTRIES) {
    const entry = path.join(directory, name);
    if (!(await exists(entry))) continue;
    // A symbolic link goes, not its target.
    await fs.rm(entry, { recursive: true, force: true });
    removed.push(entry);
  }
  return removed;
}

async function exists(entry) {
  try {
    await fs.lstat(entry);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

/** Escape the message of a workflow command, as GitHub Actions reads it. */
function commandMessage(text) {
  return text
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

if (process.argv[1] === import.meta.filename) {
  const [directory] = process.argv.slice(2);
  if (!directory) throw new Error("Usage: static-upload.mjs directory");
  for (const entry of await keepStaticFiles(directory))
    process.stdout.write(
      `::warning title=Server code removed::${commandMessage(
        `Pages runs ${entry} as server code, so the preview deploy removed it and publishes the static files only.`,
      )}\n`,
    );
}
