import fs from "node:fs/promises";
import path from "node:path";

import { pathList } from "./copy-paths.mjs";
import { git, nulRecords } from "./processes.mjs";

/**
 * Write files of the commit into a folder: a source read through the
 * temporary index. Git writes a symlink as a symlink, keeps the executable
 * bit, and applies the `.gitattributes` of the commit. It overwrites no file.
 */
export async function checkoutFiles(snapshot, folder, files) {
  const args = ["checkout-index", "-z", "--stdin", `--prefix=${folder}/`];
  await git(snapshot.source, args, {
    env: snapshot.indexEnv,
    input: files.join("\0"),
  });
}

/**
 * Install the prepared copy into the target: remove the tracked files of the
 * target, write the public files of the commit, copy the generated root files
 * from the prepared folder, stage exactly the public files, and give each
 * copied entry the mode of the commit. Then check the index of the target.
 * `progress.written` turns true when the clear step succeeded. Resolve the
 * number of removed files and each problem of the check. Git in the target
 * never takes the temporary index.
 */
export async function installCopy(copy, progress) {
  const { snapshot, target, env, publicFiles, folder, generated } = copy;
  const tracked = nulRecords(await git(target, ["ls-files", "-z"], { env }));
  const remove = ["rm", "-r", "-q", "--ignore-unmatch", "--", "."];
  await git(target, remove, { env });
  progress.written = true;
  const written = publicFiles.filter((file) => !generated.includes(file));
  await checkoutFiles(snapshot, target, written);
  for (const file of generated) {
    const from = path.join(folder, file);
    await fs.copyFile(
      from,
      path.join(target, file),
      fs.constants.COPYFILE_EXCL,
    );
  }
  const stage = ["--literal-pathspecs", "add", "-f", "--pathspec-from-file=-"];
  await git(target, [...stage, "--pathspec-file-nul"], {
    env,
    input: publicFiles.join("\0"),
  });
  const listing = ["ls-files", "-s", "-z"];
  const commit = stageEntries(
    await git(snapshot.source, listing, { env: snapshot.indexEnv }),
  );
  await restoreModes(target, env, written, commit);
  return {
    removedFiles: new Set(tracked).size,
    problems: await indexProblems({ ...copy, commit }),
  };
}

/**
 * Give each copied entry the mode of the commit when Git staged another mode.
 * With `core.filemode=false`, Git stages a new file without the executable
 * bit, and with `core.symlinks=false`, a symlink as a file. The blob stays.
 */
async function restoreModes(target, env, files, commit) {
  const staged = stageEntries(
    await git(target, ["ls-files", "-s", "-z"], { env }),
  );
  const records = files
    .filter((file) => staged.has(file) && commit.has(file))
    .filter((file) => staged.get(file).mode !== commit.get(file).mode)
    .map(
      (file) => `${commit.get(file).mode} ${staged.get(file).blob}\t${file}\0`,
    );
  if (records.length > 0)
    await git(target, ["update-index", "-z", "--index-info"], {
      env,
      input: records.join(""),
    });
}

/**
 * The index of the target holds exactly the public files. Each copied file has
 * the mode and the blob of the commit, and each generated file has the blob
 * of the file in the prepared folder.
 */
async function indexProblems({
  snapshot,
  target,
  env,
  publicFiles,
  folder,
  generated,
  commit,
}) {
  const staged = stageEntries(
    await git(target, ["ls-files", "-s", "-z"], { env }),
  );
  const expected = new Set(publicFiles);
  const missing = publicFiles.filter((file) => !staged.has(file));
  const extra = [...staged.keys()].filter((file) => !expected.has(file));
  const copied = publicFiles
    .filter(
      (file) =>
        !generated.includes(file) &&
        staged.has(file) &&
        !sameEntry(staged.get(file), commit.get(file)),
    )
    .map(
      (file) =>
        `${file} (staged ${entryText(staged.get(file))}, commit ${entryText(commit.get(file))})`,
    );
  const changed = [];
  for (const file of generated) {
    const hash = [
      "hash-object",
      `--path=${file}`,
      "--",
      path.join(folder, file),
    ];
    const blob = (await git(target, hash, { env })).trim();
    if (staged.get(file)?.blob !== blob) changed.push(file);
  }
  const problems = [];
  if (missing.length > 0)
    problems.push(
      `the target index lacks these public files: ${pathList(missing)}`,
    );
  if (extra.length > 0)
    problems.push(
      `the target index holds these files that no glob matches: ${pathList(extra)}`,
    );
  if (copied.length > 0)
    problems.push(
      `the target index holds another mode or content than commit ${snapshot.short} for these files: ${pathList(copied)}. A Git setting of the target, such as core.filemode or core.symlinks, can change a mode.`,
    );
  if (changed.length > 0)
    problems.push(
      `the target index holds another content than the generated files: ${pathList(changed)}`,
    );
  return problems;
}

/** The mode and the short blob ID of an index entry, for a message. */
function entryText(entry) {
  return entry === undefined
    ? "no entry"
    : `${entry.mode} ${entry.blob.slice(0, 9)}`;
}

function sameEntry(left, right) {
  return left?.mode === right?.mode && left?.blob === right?.blob;
}

/** The mode and the blob of each index entry, by path. */
function stageEntries(output) {
  const entries = new Map();
  for (const record of nulRecords(output)) {
    const tab = record.indexOf("\t");
    const [mode, blob] = record.slice(0, tab).split(" ");
    entries.set(record.slice(tab + 1), { mode, blob });
  }
  return entries;
}
